import { attention } from "micromark-core-commonmark";
import { gfm } from "micromark-extension-gfm";
import { push, splice } from "micromark-util-chunked";
import { resolveAll } from "micromark-util-resolve-all";

// Resolver work is linear in source size with headroom for canonical event
// expansion; the ceiling also bounds very large aggregate documents.
const ATTENTION_RESOLVER_WORK_MAX = 1_999_000;
const ATTENTION_RESOLVER_BASE_WORK = 1_024;
const ATTENTION_RESOLVER_WORK_PER_CODE_UNIT = 16;
const GFM_TABLE_PARSE_MAX_COLUMNS = 256;
const GFM_TABLE_PARSE_MAX_CELLS = 4096;

type AttentionResolver = NonNullable<(typeof attention)["resolveAll"]>;
type GfmExtension = ReturnType<typeof gfm>;
type MarkdownEvents = Parameters<AttentionResolver>[0];
type MarkdownEvent = MarkdownEvents[number];
type MarkdownToken = MarkdownEvent[1];

interface ResolverWorkLedger {
  remainingBackwardSteps: number;
}

interface TableWorkLedger {
  remainingCells: number;
}

class MarkdownWorkBudgetError extends Error {
  override readonly name: string;

  constructor() {
    super("Markdown parser work budget exceeded");
    this.name = "MarkdownWorkBudgetError";
  }
}

/**
 * Bound the actual backwards steps performed by the canonical CommonMark and
 * GFM delimiter resolvers. Matched pairs stay linear while unmatched or
 * incompatible delimiter families consume the shared document budget.
 */
export function createBoundedMarkdownExtensions(
  markdown: string,
): readonly [GfmExtension, GfmExtension] {
  const ledger: ResolverWorkLedger = {
    remainingBackwardSteps: Math.min(
      ATTENTION_RESOLVER_WORK_MAX,
      ATTENTION_RESOLVER_BASE_WORK + markdown.length * ATTENTION_RESOLVER_WORK_PER_CODE_UNIT,
    ),
  };
  return [createAttentionBudgetExtension(ledger), createBoundedGfmExtension(markdown, ledger)];
}

function createAttentionBudgetExtension(ledger: ResolverWorkLedger): GfmExtension {
  const budgetedAttention: typeof attention = {
    ...attention,
    name: "reactBlockKitAttentionBudget",
    resolveAll: createBudgetedAttentionResolver(ledger),
  };
  return {
    insideSpan: { null: [budgetedAttention] },
    text: {
      42: budgetedAttention,
      95: budgetedAttention,
    },
  };
}

/**
 * Wrap the canonical GFM extension so valid tables are charged during
 * tokenization, before its event-editing resolver runs. Failed table
 * candidates and literal/code regions therefore retain canonical treatment.
 */
function createBoundedGfmExtension(
  markdown: string,
  resolverLedger: ResolverWorkLedger,
): GfmExtension {
  const extension = gfm();
  const flowConstructs = extension.flow?.["null"];
  if (!Array.isArray(flowConstructs)) {
    throw new Error("The canonical GFM table construct is unavailable");
  }
  const tableIndex = flowConstructs.findIndex((construct) => construct.name === "table");
  const tableConstruct = flowConstructs[tableIndex];
  if (tableConstruct?.tokenize === undefined) {
    throw new Error("The canonical GFM table tokenizer is unavailable");
  }
  const strikeEntry = extension.text?.[126];
  const strikeConstruct = Array.isArray(strikeEntry)
    ? strikeEntry.find((construct) => construct.name === "strikethrough")
    : strikeEntry;
  const insideSpanConstructs = extension.insideSpan?.["null"];
  if (strikeConstruct?.resolveAll === undefined || !Array.isArray(insideSpanConstructs)) {
    throw new Error("The canonical GFM strikethrough resolver is unavailable");
  }

  const ledger: TableWorkLedger = { remainingCells: GFM_TABLE_PARSE_MAX_CELLS };
  const tokenizeTable = tableConstruct.tokenize;
  const boundedTable: typeof tableConstruct = {
    ...tableConstruct,
    name: "reactBlockKitTableBudget",
    tokenize(effects, ok, nok) {
      let inHeader = false;
      let headerCells = 0;
      const trackingEffects: typeof effects = {
        ...effects,
        enter(type, fields) {
          const token = effects.enter(type, fields);
          const tokenType: string = type;
          if (tokenType === "tableHead") {
            inHeader = true;
          }
          return token;
        },
        exit(type) {
          const token = effects.exit(type);
          const tokenType: string = type;
          if (tokenType === "tableRow") {
            const cells = rowCellCount(markdown, token.start.offset, token.end.offset);
            if (inHeader) {
              headerCells = cells;
            } else {
              chargeTableWork(cells, cells, ledger);
            }
          } else if (tokenType === "tableDelimiterRow") {
            const delimiterCells = rowCellCount(markdown, token.start.offset, token.end.offset);
            const columns = Math.max(headerCells, delimiterCells);
            chargeTableWork(columns, columns * 2, ledger);
          } else if (tokenType === "tableHead") {
            inHeader = false;
          }
          return token;
        },
      };
      return tokenizeTable.call(this, trackingEffects, ok, nok);
    },
  };
  const boundedStrikethrough: typeof strikeConstruct = {
    ...strikeConstruct,
    name: "reactBlockKitStrikethroughBudget",
    resolveAll: createBudgetedStrikethroughResolver(resolverLedger),
  };
  const boundedStrikeEntry = Array.isArray(strikeEntry)
    ? strikeEntry.map((construct) =>
        construct === strikeConstruct ? boundedStrikethrough : construct,
      )
    : boundedStrikethrough;
  return {
    ...extension,
    flow: {
      ...extension.flow,
      null: flowConstructs.map((construct, index) =>
        index === tableIndex ? boundedTable : construct,
      ),
    },
    insideSpan: {
      ...extension.insideSpan,
      null: insideSpanConstructs.map((construct) =>
        construct === strikeConstruct ? boundedStrikethrough : construct,
      ),
    },
    text: {
      ...extension.text,
      126: boundedStrikeEntry,
    },
  };
}

export function isMarkdownWorkBudgetError(value: unknown): value is MarkdownWorkBudgetError {
  return value instanceof MarkdownWorkBudgetError;
}

/*
 * Resolver event-editing logic below is adapted from micromark-core-commonmark
 * and micromark-extension-gfm-strikethrough.
 *
 * The MIT License
 * Copyright (c) Titus Wormer <tituswormer@gmail.com>
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in
 * all copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 */

/**
 * This is the upstream micromark CommonMark resolver with one bounded charge
 * in its backwards-search loop. Keeping the event edits canonical avoids a
 * source-level estimate that either misses mixed syntax or rejects cheap pairs.
 */
function createBudgetedAttentionResolver(ledger: ResolverWorkLedger): AttentionResolver {
  return (events, context) => {
    let index = -1;
    while (++index < events.length) {
      if (
        events[index]?.[0] === "enter" &&
        events[index]?.[1].type === "attentionSequence" &&
        tokenCanClose(events[index]?.[1])
      ) {
        let open = index;
        while (open--) {
          chargeResolverStep(ledger);
          const openingToken = events[open]?.[1];
          const closingToken = events[index]?.[1];
          if (
            events[open]?.[0] === "exit" &&
            openingToken?.type === "attentionSequence" &&
            tokenCanOpen(openingToken) &&
            closingToken !== undefined &&
            context.sliceSerialize(openingToken).charCodeAt(0) ===
              context.sliceSerialize(closingToken).charCodeAt(0)
          ) {
            const openingSize = tokenSize(openingToken);
            const closingSize = tokenSize(closingToken);
            if (
              (tokenCanClose(openingToken) || tokenCanOpen(closingToken)) &&
              closingSize % 3 !== 0 &&
              (openingSize + closingSize) % 3 === 0
            ) {
              continue;
            }

            const use = openingSize > 1 && closingSize > 1 ? 2 : 1;
            const start = { ...openingToken.end };
            const end = { ...closingToken.start };
            movePoint(start, -use);
            movePoint(end, use);
            const sequenceType = use > 1 ? "strongSequence" : "emphasisSequence";
            const textType = use > 1 ? "strongText" : "emphasisText";
            const groupType = use > 1 ? "strong" : "emphasis";
            const openingSequence: MarkdownToken = {
              type: sequenceType,
              start,
              end: { ...openingToken.end },
            };
            const closingSequence: MarkdownToken = {
              type: sequenceType,
              start: { ...closingToken.start },
              end,
            };
            const text: MarkdownToken = {
              type: textType,
              start: { ...openingToken.end },
              end: { ...closingToken.start },
            };
            const group: MarkdownToken = {
              type: groupType,
              start: { ...openingSequence.start },
              end: { ...closingSequence.end },
            };

            openingToken.end = { ...openingSequence.start };
            closingToken.start = { ...closingSequence.end };
            let nextEvents: MarkdownEvents = [];
            if (tokenSize(openingToken) > 0) {
              nextEvents = push(nextEvents, [
                ["enter", openingToken, context],
                ["exit", openingToken, context],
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
              resolveAll(
                context.parser.constructs.insideSpan.null ?? [],
                events.slice(open + 1, index),
                context,
              ),
            );
            nextEvents = push(nextEvents, [
              ["exit", text, context],
              ["enter", closingSequence, context],
              ["exit", closingSequence, context],
              ["exit", group, context],
            ]);

            let offset = 0;
            if (tokenSize(closingToken) > 0) {
              offset = 2;
              nextEvents = push(nextEvents, [
                ["enter", closingToken, context],
                ["exit", closingToken, context],
              ]);
            }
            splice(events, open - 1, index - open + 3, nextEvents);
            index = open + nextEvents.length - offset - 2;
            break;
          }
        }
      }
    }

    for (const event of events) {
      if (event[1].type === "attentionSequence") {
        event[1].type = "data";
      }
    }
    return events;
  };
}

/**
 * This mirrors the upstream GFM strikethrough resolver and shares the same
 * backwards-step ledger as CommonMark attention.
 */
function createBudgetedStrikethroughResolver(ledger: ResolverWorkLedger): AttentionResolver {
  return (events, context) => {
    let index = -1;
    while (++index < events.length) {
      if (
        events[index]?.[0] === "enter" &&
        events[index]?.[1].type === "strikethroughSequenceTemporary" &&
        tokenCanClose(events[index]?.[1])
      ) {
        let open = index;
        while (open--) {
          chargeResolverStep(ledger);
          const openingToken = events[open]?.[1];
          const closingToken = events[index]?.[1];
          if (
            events[open]?.[0] === "exit" &&
            openingToken?.type === "strikethroughSequenceTemporary" &&
            tokenCanOpen(openingToken) &&
            closingToken !== undefined &&
            tokenSize(openingToken) === tokenSize(closingToken)
          ) {
            openingToken.type = "strikethroughSequence";
            closingToken.type = "strikethroughSequence";
            const strikethrough: MarkdownToken = {
              type: "strikethrough",
              start: { ...openingToken.start },
              end: { ...closingToken.end },
            };
            const text: MarkdownToken = {
              type: "strikethroughText",
              start: { ...openingToken.end },
              end: { ...closingToken.start },
            };
            const nextEvents: MarkdownEvents = [
              ["enter", strikethrough, context],
              ["enter", openingToken, context],
              ["exit", openingToken, context],
              ["enter", text, context],
            ];
            const insideSpan = context.parser.constructs.insideSpan.null ?? [];
            if (insideSpan.length > 0) {
              splice(
                nextEvents,
                nextEvents.length,
                0,
                resolveAll(insideSpan, events.slice(open + 1, index), context),
              );
            }
            splice(nextEvents, nextEvents.length, 0, [
              ["exit", text, context],
              ["enter", closingToken, context],
              ["exit", closingToken, context],
              ["exit", strikethrough, context],
            ]);
            splice(events, open - 1, index - open + 3, nextEvents);
            index = open + nextEvents.length - 2;
            break;
          }
        }
      }
    }

    for (const event of events) {
      if (event[1].type === "strikethroughSequenceTemporary") {
        event[1].type = "data";
      }
    }
    return events;
  };
}

function chargeResolverStep(ledger: ResolverWorkLedger): void {
  if (ledger.remainingBackwardSteps === 0) {
    throw new MarkdownWorkBudgetError();
  }
  ledger.remainingBackwardSteps -= 1;
}

function tokenSize(token: MarkdownToken): number {
  return token.end.offset - token.start.offset;
}

function tokenCanOpen(token: MarkdownToken | undefined): boolean {
  return token !== undefined && Reflect.get(token, "_open") === true;
}

function tokenCanClose(token: MarkdownToken | undefined): boolean {
  return token !== undefined && Reflect.get(token, "_close") === true;
}

function movePoint(point: MarkdownToken["start"], offset: number): void {
  point.column += offset;
  point.offset += offset;
  const bufferIndex = Reflect.get(point, "_bufferIndex");
  if (typeof bufferIndex === "number") {
    Reflect.set(point, "_bufferIndex", bufferIndex + offset);
  }
}

function chargeTableWork(columns: number, cells: number, ledger: TableWorkLedger): void {
  if (columns > GFM_TABLE_PARSE_MAX_COLUMNS || cells > ledger.remainingCells) {
    throw new MarkdownWorkBudgetError();
  }
  ledger.remainingCells -= cells;
}

function rowCellCount(markdown: string, start: number, end: number): number {
  let dividers = 0;
  let backslashes = 0;
  let first = start;
  let last = end - 1;
  while (first < end && (markdown[first] === " " || markdown[first] === "\t")) {
    first += 1;
  }
  while (last >= first && (markdown[last] === " " || markdown[last] === "\t")) {
    last -= 1;
  }
  for (let index = first; index <= last; index += 1) {
    const character = markdown[index];
    if (character === "\\") {
      backslashes += 1;
      continue;
    }
    if (character === "|" && backslashes % 2 === 0) {
      dividers += 1;
    }
    backslashes = 0;
  }
  if (dividers === 0) {
    return 1;
  }
  const leadingDivider = markdown[first] === "|";
  const trailingDivider = markdown[last] === "|" && trailingPipeIsUnescaped(markdown, first, last);
  return dividers + 1 - Number(leadingDivider) - Number(trailingDivider);
}

function trailingPipeIsUnescaped(markdown: string, start: number, end: number): boolean {
  let backslashes = 0;
  for (let index = end - 1; index >= start && markdown[index] === "\\"; index -= 1) {
    backslashes += 1;
  }
  return backslashes % 2 === 0;
}
