import { attention } from "micromark-core-commonmark";

import { brandErrorPrototype, hasErrorBrand } from "../errors.js";

/**
 * Bound the ambiguous attention runs that make micromark's CommonMark
 * attention resolver superlinear. Ordinary opener/closer pairs do not consume
 * this budget.
 */
export const AMBIGUOUS_ATTENTION_RUN_MAX: number = 2_048;

type AttentionResolveAll = NonNullable<(typeof attention)["resolveAll"]>;
type AttentionEvents = Parameters<AttentionResolveAll>[0];
type AttentionContext = Parameters<AttentionResolveAll>[1];
const resolveAttention = attention.resolveAll as AttentionResolveAll;
const ATTENTION_PARSE_BUDGET_SENTINEL_BRAND = Symbol.for("slackmark.private.attentionParseBudget");

class AttentionParseBudgetError extends Error {
  static {
    brandErrorPrototype(this.prototype, ATTENTION_PARSE_BUDGET_SENTINEL_BRAND);
  }

  override readonly name: string;
  readonly code: "attention_parse_budget_exceeded";
  readonly stage: "parse";
  readonly retryable: false;
  readonly line: number;
  readonly offset: number;
  readonly observed: number;
  readonly limit: number;

  constructor(line: number, offset: number, observed: number, limit: number) {
    super(
      `Ambiguous emphasis attention exceeds parser safety limit of ${String(limit)} runs at line ${String(line)} (observed ${String(observed)})`,
    );
    this.name = "AttentionParseBudgetError";
    this.code = "attention_parse_budget_exceeded";
    this.stage = "parse";
    this.retryable = false;
    this.line = line;
    this.offset = offset;
    this.observed = observed;
    this.limit = limit;
  }
}

const budgetedAttention: typeof attention = {
  ...attention,
  name: "slackmarkAttentionBudget",
  resolveAll: resolveAllAttentionWithBudget,
};

/**
 * Replace micromark's attention construct through its extension API. The
 * canonical tokenizer still classifies containers and literal regions; this
 * wrapper only counts the resulting resolver events before delegating to the
 * upstream resolver.
 */
export function attentionBudgetExtension(): {
  readonly text: {
    readonly 42: typeof budgetedAttention;
    readonly 95: typeof budgetedAttention;
  };
} {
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
  events: AttentionEvents,
  context: AttentionContext,
): AttentionEvents {
  let ambiguousRuns = 0;
  for (const event of events) {
    const token = event[1];
    if (
      event[0] === "enter" &&
      token.type === "attentionSequence" &&
      Reflect.get(token, "_open") === true &&
      Reflect.get(token, "_close") === true
    ) {
      ambiguousRuns += 1;
      if (ambiguousRuns > AMBIGUOUS_ATTENTION_RUN_MAX) {
        throw new AttentionParseBudgetError(
          token.start.line,
          token.start.offset,
          ambiguousRuns,
          AMBIGUOUS_ATTENTION_RUN_MAX,
        );
      }
    }
  }
  return resolveAttention(events, context);
}
