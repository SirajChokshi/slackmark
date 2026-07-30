import { attention } from "micromark-core-commonmark";
import { gfm } from "micromark-extension-gfm";

// A valid Slack payload contains at most 12k aggregate markdown characters.
// This ceiling still permits 512 simple formatted spans in one block. July
// 2026 calibration kept accepted delimiter-dense and link-heavy inputs below
// 25ms while rejecting the superlinear families during canonical tokenization.
const MARKDOWN_DELIMITER_SEQUENCE_MAX = 1_024;
const GFM_TABLE_PARSE_MAX_COLUMNS = 256;
const GFM_TABLE_PARSE_MAX_CELLS = 4_096;

type AttentionConstruct = typeof attention;
type GfmExtension = ReturnType<typeof gfm>;
type SequenceTokenType = "attentionSequence" | "strikethroughSequenceTemporary";

interface DelimiterSequenceLedger {
  remaining: number;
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
 * Count only delimiter sequences accepted by the canonical tokenizers. The
 * tokenizer completes before its resolver receives the event slice, so an
 * over-limit document falls back without duplicating delimiter matching.
 */
export function createBoundedMarkdownExtensions(
  markdown: string,
): readonly [GfmExtension, GfmExtension] {
  const ledger: DelimiterSequenceLedger = {
    remaining: MARKDOWN_DELIMITER_SEQUENCE_MAX,
  };
  return [createBoundedAttentionExtension(ledger), createBoundedGfmExtension(markdown, ledger)];
}

export function isMarkdownWorkBudgetError(value: unknown): value is MarkdownWorkBudgetError {
  return value instanceof MarkdownWorkBudgetError;
}

function createBoundedAttentionExtension(ledger: DelimiterSequenceLedger): GfmExtension {
  const boundedAttention = withSequenceBound(attention, "attentionSequence", ledger);
  return {
    insideSpan: { null: [boundedAttention] },
    text: {
      42: boundedAttention,
      95: boundedAttention,
    },
  };
}

/**
 * Preserve the canonical combined GFM extension while replacing its unique
 * public strikethrough and table construct slots with tokenizer-only guards.
 * Structural assertions fail tests on an incompatible upstream API change.
 */
function createBoundedGfmExtension(
  markdown: string,
  delimiterLedger: DelimiterSequenceLedger,
): GfmExtension {
  const extension = gfm();
  const flowConstructs = extension.flow?.["null"];
  const tableConstruct =
    Array.isArray(flowConstructs) && flowConstructs.length === 1 ? flowConstructs[0] : undefined;
  if (tableConstruct?.tokenize === undefined) {
    throw new Error("The canonical GFM table construct shape is incompatible");
  }

  const strikeEntry = extension.text?.[126];
  const strikeConstruct = Array.isArray(strikeEntry)
    ? strikeEntry.length === 1
      ? strikeEntry[0]
      : undefined
    : strikeEntry;
  const insideSpanConstructs = extension.insideSpan?.["null"];
  if (
    strikeConstruct?.tokenize === undefined ||
    !Array.isArray(insideSpanConstructs) ||
    insideSpanConstructs.length !== 1 ||
    insideSpanConstructs[0] !== strikeConstruct
  ) {
    throw new Error("The canonical GFM strikethrough construct shape is incompatible");
  }

  const boundedStrikethrough = withSequenceBound(
    strikeConstruct,
    "strikethroughSequenceTemporary",
    delimiterLedger,
  );
  return {
    ...extension,
    flow: {
      ...extension.flow,
      null: [withTableBound(tableConstruct, markdown)],
    },
    insideSpan: {
      ...extension.insideSpan,
      null: [boundedStrikethrough],
    },
    text: {
      ...extension.text,
      126: Array.isArray(strikeEntry) ? [boundedStrikethrough] : boundedStrikethrough,
    },
  };
}

function withSequenceBound(
  construct: AttentionConstruct,
  sequenceType: SequenceTokenType,
  ledger: DelimiterSequenceLedger,
): AttentionConstruct {
  const tokenize = construct.tokenize;
  if (tokenize === undefined) {
    throw new Error("The canonical delimiter tokenizer is unavailable");
  }
  return {
    ...construct,
    tokenize(effects, ok, nok) {
      const trackingEffects: typeof effects = {
        ...effects,
        exit(type) {
          const token = effects.exit(type);
          if (type === sequenceType) {
            chargeDelimiterSequence(ledger);
          }
          return token;
        },
      };
      return tokenize.call(this, trackingEffects, ok, nok);
    },
  };
}

function chargeDelimiterSequence(ledger: DelimiterSequenceLedger): void {
  if (ledger.remaining === 0) {
    throw new MarkdownWorkBudgetError();
  }
  ledger.remaining -= 1;
}

function withTableBound(construct: AttentionConstruct, markdown: string): AttentionConstruct {
  const ledger: TableWorkLedger = { remainingCells: GFM_TABLE_PARSE_MAX_CELLS };
  const tokenize = construct.tokenize;
  if (tokenize === undefined) {
    throw new Error("The canonical GFM table tokenizer is unavailable");
  }
  return {
    ...construct,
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
      return tokenize.call(this, trackingEffects, ok, nok);
    },
  };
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
