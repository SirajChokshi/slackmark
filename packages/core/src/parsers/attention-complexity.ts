import { attention } from "micromark-core-commonmark";
import { push, splice } from "micromark-util-chunked";
import { resolveAll as resolveAllConstructs } from "micromark-util-resolve-all";
import type { Construct, Event, Point, Token, TokenizeContext } from "micromark-util-types";

import { brandErrorPrototype, hasErrorBrand } from "../errors.js";

/**
 * Maximum weighted event-array operations in micromark's attention resolver.
 * Direct JavaScript event accesses cost 16 work units; event copies and native
 * bulk splice reads/writes cost one. That ratio reflects measured throughput:
 * indexed resolver scans are at least an order of magnitude slower per event
 * than V8's native bulk array movement.
 *
 * `bench/attention-complexity.mjs` keeps the three adversarial families below
 * a 75 ms median on the Node 22 reference runner while accepting 2,400
 * adjacent emphasis pairs and forty 225-pair paragraphs unchanged. Elapsed
 * time calibrates this deterministic 64M-unit budget but is never an input to
 * parsing.
 */
export const ATTENTION_RESOLVER_WORK_MAX: number = 64_000_000;

const DIRECT_EVENT_ACCESS_WORK = 16;
const BULK_EVENT_ACCESS_WORK = 1;
const resolveAttention = attention.resolveAll;
const ATTENTION_PARSE_BUDGET_SENTINEL_BRAND = Symbol.for("slackmark.private.attentionParseBudget");

interface AttentionResolverWorkLedger {
  readonly limit: number;
  remaining: number;
  line: number;
  offset: number;
}

class AttentionParseBudgetError extends Error {
  static {
    brandErrorPrototype(this.prototype, ATTENTION_PARSE_BUDGET_SENTINEL_BRAND);
  }

  override readonly name: string;
  readonly code: "attention_resolver_work_budget_exceeded";
  readonly stage: "parse";
  readonly retryable: false;
  readonly line: number;
  readonly offset: number;
  readonly observedResolverWork: number;
  readonly resolverWorkLimit: number;

  constructor(
    line: number,
    offset: number,
    observedResolverWork: number,
    resolverWorkLimit: number,
  ) {
    super(
      `Markdown attention resolver exceeds safety limit of ${String(resolverWorkLimit)} weighted event operations at line ${String(line)} (observed at least ${String(observedResolverWork)})`,
    );
    this.name = "AttentionParseBudgetError";
    this.code = "attention_resolver_work_budget_exceeded";
    this.stage = "parse";
    this.retryable = false;
    this.line = line;
    this.offset = offset;
    this.observedResolverWork = observedResolverWork;
    this.resolverWorkLimit = resolverWorkLimit;
  }
}

/**
 * Replace micromark's attention construct through its extension API. The
 * canonical tokenizer still classifies containers and literal regions.
 *
 * The resolver below is an operation-instrumented copy of
 * `micromark-core-commonmark@2.0.3/lib/attention.js` (SHA-256
 * 0c4d5d13b7c56ed8e3c7b4617a1a2624c827576e652e65140478c47545526314).
 * The dependency is pinned exactly: its event accesses are charged at their
 * source locations, and copy/splice work is charged before native array work.
 * Nested attention resolution shares the same parse-local ledger.
 */
export function createAttentionBudgetExtension(workLimit: number = ATTENTION_RESOLVER_WORK_MAX): {
  readonly text: {
    readonly 42: typeof attention;
    readonly 95: typeof attention;
  };
} {
  const ledger: AttentionResolverWorkLedger = {
    limit: workLimit,
    remaining: workLimit,
    line: 1,
    offset: 0,
  };
  const recursiveContexts = new WeakMap<TokenizeContext, TokenizeContext>();
  const budgetedAttention: typeof attention = {
    ...attention,
    name: "slackmarkAttentionBudget",
    resolveAll(events, context) {
      const recursiveContext = getRecursiveContext(context, budgetedAttention, recursiveContexts);
      return resolveAllAttentionWithBudget(events, recursiveContext, ledger);
    },
  };
  return {
    text: {
      42: budgetedAttention,
      95: budgetedAttention,
    },
  };
}

export function isAttentionParseBudgetError(value: unknown): value is AttentionParseBudgetError {
  return hasErrorBrand(value, ATTENTION_PARSE_BUDGET_SENTINEL_BRAND);
}

function resolveAllAttentionWithBudget(
  events: Array<Event>,
  context: TokenizeContext,
  ledger: AttentionResolverWorkLedger,
): Array<Event> {
  let index = -1;
  let open: number;
  let group: Token;
  let text: Token;
  let openingSequence: Token;
  let closingSequence: Token;
  let use: number;
  let nextEvents: Array<Event>;
  let offset: number;

  while (++index < readEventLength(events, ledger)) {
    if (
      readEvent(events, index, ledger)[0] === "enter" &&
      readEvent(events, index, ledger)[1].type === "attentionSequence" &&
      Reflect.get(readEvent(events, index, ledger)[1], "_close") === true
    ) {
      open = index;

      while (open--) {
        if (
          readEvent(events, open, ledger)[0] === "exit" &&
          readEvent(events, open, ledger)[1].type === "attentionSequence" &&
          Reflect.get(readEvent(events, open, ledger)[1], "_open") === true &&
          context.sliceSerialize(readEvent(events, open, ledger)[1]).charCodeAt(0) ===
            context.sliceSerialize(readEvent(events, index, ledger)[1]).charCodeAt(0)
        ) {
          if (
            (Reflect.get(readEvent(events, open, ledger)[1], "_close") === true ||
              Reflect.get(readEvent(events, index, ledger)[1], "_open") === true) &&
            (readEvent(events, index, ledger)[1].end.offset -
              readEvent(events, index, ledger)[1].start.offset) %
              3 &&
            !(
              (readEvent(events, open, ledger)[1].end.offset -
                readEvent(events, open, ledger)[1].start.offset +
                readEvent(events, index, ledger)[1].end.offset -
                readEvent(events, index, ledger)[1].start.offset) %
              3
            )
          ) {
            continue;
          }

          use =
            readEvent(events, open, ledger)[1].end.offset -
              readEvent(events, open, ledger)[1].start.offset >
              1 &&
            readEvent(events, index, ledger)[1].end.offset -
              readEvent(events, index, ledger)[1].start.offset >
              1
              ? 2
              : 1;
          const start = {
            ...readEvent(events, open, ledger)[1].end,
          };
          const end = {
            ...readEvent(events, index, ledger)[1].start,
          };
          movePoint(start, -use);
          movePoint(end, use);
          openingSequence = {
            type: use > 1 ? "strongSequence" : "emphasisSequence",
            start,
            end: {
              ...readEvent(events, open, ledger)[1].end,
            },
          };
          closingSequence = {
            type: use > 1 ? "strongSequence" : "emphasisSequence",
            start: {
              ...readEvent(events, index, ledger)[1].start,
            },
            end,
          };
          text = {
            type: use > 1 ? "strongText" : "emphasisText",
            start: {
              ...readEvent(events, open, ledger)[1].end,
            },
            end: {
              ...readEvent(events, index, ledger)[1].start,
            },
          };
          group = {
            type: use > 1 ? "strong" : "emphasis",
            start: {
              ...openingSequence.start,
            },
            end: {
              ...closingSequence.end,
            },
          };
          readEvent(events, open, ledger)[1].end = {
            ...openingSequence.start,
          };
          readEvent(events, index, ledger)[1].start = {
            ...closingSequence.end,
          };
          nextEvents = [];

          if (
            readEvent(events, open, ledger)[1].end.offset -
            readEvent(events, open, ledger)[1].start.offset
          ) {
            nextEvents = push(nextEvents, [
              ["enter", readEvent(events, open, ledger)[1], context],
              ["exit", readEvent(events, open, ledger)[1], context],
            ]);
          }

          nextEvents = push(nextEvents, [
            ["enter", group, context],
            ["enter", openingSequence, context],
            ["exit", openingSequence, context],
            ["enter", text, context],
          ]);

          nextEvents = push(
            nextEvents,
            resolveAllConstructs(
              context.parser.constructs.insideSpan.null ?? [],
              sliceEvents(events, open + 1, index, ledger),
              context,
            ),
          );

          nextEvents = push(nextEvents, [
            ["exit", text, context],
            ["enter", closingSequence, context],
            ["exit", closingSequence, context],
            ["exit", group, context],
          ]);

          if (
            readEvent(events, index, ledger)[1].end.offset -
            readEvent(events, index, ledger)[1].start.offset
          ) {
            offset = 2;
            nextEvents = push(nextEvents, [
              ["enter", readEvent(events, index, ledger)[1], context],
              ["exit", readEvent(events, index, ledger)[1], context],
            ]);
          } else {
            offset = 0;
          }
          spliceEvents(events, open - 1, index - open + 3, nextEvents, ledger);
          index = open + nextEvents.length - offset - 2;
          break;
        }
      }
    }
  }

  index = -1;
  while (++index < readEventLength(events, ledger)) {
    if (readEvent(events, index, ledger)[1].type === "attentionSequence") {
      readEvent(events, index, ledger)[1].type = "data";
    }
  }
  return events;
}

function readEvent(
  events: Array<Event>,
  index: number,
  ledger: AttentionResolverWorkLedger,
): Event {
  const event = events[index];
  if (event === undefined) {
    throw new Error(`Missing micromark resolver event at index ${String(index)}`);
  }
  chargeResolverWork(ledger, DIRECT_EVENT_ACCESS_WORK, event[1].start);
  return event;
}

function readEventLength(events: Array<Event>, ledger: AttentionResolverWorkLedger): number {
  chargeResolverWork(ledger, DIRECT_EVENT_ACCESS_WORK);
  return events.length;
}

function sliceEvents(
  events: Array<Event>,
  start: number,
  end: number,
  ledger: AttentionResolverWorkLedger,
): Array<Event> {
  const copiedEvents = Math.max(0, normalizeArrayIndex(end, events.length) - start);
  chargeResolverWork(ledger, copiedEvents * BULK_EVENT_ACCESS_WORK);
  return events.slice(start, end);
}

function spliceEvents(
  events: Array<Event>,
  start: number,
  remove: number,
  items: Array<Event>,
  ledger: AttentionResolverWorkLedger,
): void {
  const normalizedStart = normalizeArrayIndex(start, events.length);
  const deletedEvents = Math.min(Math.max(remove, 0), events.length - normalizedStart);
  const shiftedEvents = events.length - normalizedStart - deletedEvents;
  const trailingDeletes = Math.max(0, deletedEvents - items.length);
  const eventReadsAndWrites = deletedEvents + shiftedEvents * 2 + trailingDeletes + items.length;
  chargeResolverWork(ledger, eventReadsAndWrites * BULK_EVENT_ACCESS_WORK);
  splice(events, start, remove, items);
}

function normalizeArrayIndex(index: number, length: number): number {
  return index < 0 ? Math.max(length + index, 0) : Math.min(index, length);
}

function chargeResolverWork(
  ledger: AttentionResolverWorkLedger,
  amount: number,
  point?: Point,
): void {
  if (point !== undefined) {
    ledger.line = point.line;
    ledger.offset = point.offset;
  }
  if (amount > ledger.remaining) {
    throw new AttentionParseBudgetError(ledger.line, ledger.offset, ledger.limit + 1, ledger.limit);
  }
  ledger.remaining -= amount;
}

function getRecursiveContext(
  context: TokenizeContext,
  budgetedAttention: Construct,
  cache: WeakMap<TokenizeContext, TokenizeContext>,
): TokenizeContext {
  const cached = cache.get(context);
  if (cached !== undefined) {
    return cached;
  }
  const insideSpan = context.parser.constructs.insideSpan;
  const resolvers = insideSpan.null;
  if (resolvers === undefined) {
    return context;
  }
  const budgetedResolvers = resolvers.map((construct) =>
    construct.resolveAll === resolveAttention ? budgetedAttention : construct,
  );
  const budgetedInsideSpan = new Proxy(insideSpan, {
    get(target, property, receiver) {
      return property === "null" ? budgetedResolvers : Reflect.get(target, property, receiver);
    },
  });
  const budgetedConstructs = new Proxy(context.parser.constructs, {
    get(target, property, receiver) {
      return property === "insideSpan"
        ? budgetedInsideSpan
        : Reflect.get(target, property, receiver);
    },
  });
  const budgetedParser = new Proxy(context.parser, {
    get(target, property, receiver) {
      return property === "constructs"
        ? budgetedConstructs
        : Reflect.get(target, property, receiver);
    },
  });
  const budgetedContext = new Proxy(context, {
    get(target, property, receiver) {
      return property === "parser" ? budgetedParser : Reflect.get(target, property, receiver);
    },
  });
  cache.set(context, budgetedContext);
  cache.set(budgetedContext, budgetedContext);
  return budgetedContext;
}

function movePoint(point: Point, offset: number): void {
  point.column += offset;
  point.offset += offset;
  Reflect.set(point, "_bufferIndex", Reflect.get(point, "_bufferIndex") + offset);
}
