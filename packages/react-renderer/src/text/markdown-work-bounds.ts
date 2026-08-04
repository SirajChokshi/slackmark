import { attention, blockQuote, list } from "micromark-core-commonmark";
import { gfm } from "micromark-extension-gfm";

import { MARKDOWN_DELIMITER_SEQUENCE_MAX, MARKDOWN_STRUCTURE_DEPTH_MAX } from "../constants.js";

const GFM_TABLE_PARSE_MAX_COLUMNS = 256;
const GFM_TABLE_PARSE_MAX_CELLS = 4_096;
const MARKDOWN_PARSE_LIMIT = Symbol("markdownParseLimit");

type GfmExtension = ReturnType<typeof gfm>;
type SequenceTokenType = "attentionSequence" | "strikethroughSequenceTemporary";
type StructuralMarkerTokenType = "blockQuoteMarker" | "listItemMarker";

/**
 * Count sequences accepted by the canonical delimiter tokenizers. Throwing as
 * the over-limit sequence is emitted prevents its resolver from receiving the
 * event slice without duplicating delimiter matching.
 */
export function createBoundedMarkdownExtensions(
  markdown: string,
): readonly [GfmExtension, GfmExtension, GfmExtension] {
  let remainingDelimiterSequences = MARKDOWN_DELIMITER_SEQUENCE_MAX;
  const chargeDelimiterSequence = (): void => {
    if (remainingDelimiterSequences === 0) {
      throw MARKDOWN_PARSE_LIMIT;
    }
    remainingDelimiterSequences -= 1;
  };

  return [
    createStructuralLimitExtension(),
    createAttentionLimitExtension(chargeDelimiterSequence),
    createBoundedGfmExtension(markdown, chargeDelimiterSequence),
  ];
}

export function isMarkdownWorkBudgetError(value: unknown): boolean {
  return value === MARKDOWN_PARSE_LIMIT;
}

function createStructuralLimitExtension(): GfmExtension {
  let markerLine: number | undefined;
  const markerOffsets = new Set<number>();
  const chargeMarker = (line: number, offset: number): void => {
    if (markerLine !== line) {
      markerLine = line;
      markerOffsets.clear();
    }
    if (!markerOffsets.has(offset) && markerOffsets.size >= MARKDOWN_STRUCTURE_DEPTH_MAX) {
      throw MARKDOWN_PARSE_LIMIT;
    }
    // Container checks tokenize speculatively before the real pass. The
    // source offset keeps each canonical marker single-charged.
    markerOffsets.add(offset);
  };
  const boundedBlockQuote = withStructuralBound(blockQuote, "blockQuoteMarker", chargeMarker);
  const boundedList = withStructuralBound(list, "listItemMarker", chargeMarker);

  return {
    document: {
      42: boundedList,
      43: boundedList,
      45: boundedList,
      48: boundedList,
      49: boundedList,
      50: boundedList,
      51: boundedList,
      52: boundedList,
      53: boundedList,
      54: boundedList,
      55: boundedList,
      56: boundedList,
      57: boundedList,
      62: boundedBlockQuote,
    },
  };
}

function withStructuralBound(
  construct: typeof blockQuote,
  markerType: StructuralMarkerTokenType,
  charge: (line: number, offset: number) => void,
): typeof blockQuote {
  return {
    ...construct,
    tokenize(effects, ok, nok) {
      const trackingEffects: typeof effects = {
        ...effects,
        enter(type, fields) {
          const token = effects.enter(type, fields);
          if (type === markerType) {
            charge(token.start.line, token.start.offset);
          }
          return token;
        },
      };
      return construct.tokenize.call(this, trackingEffects, ok, nok);
    },
  };
}

function createAttentionLimitExtension(charge: () => void): GfmExtension {
  const boundedAttention = withSequenceBound(attention, "attentionSequence", charge);
  return {
    insideSpan: { null: [boundedAttention] },
    text: {
      42: boundedAttention,
      95: boundedAttention,
    },
  };
}

/**
 * Preserve the canonical GFM extension while replacing its unique public
 * strikethrough and table construct slots with tokenizer-only guards.
 */
function createBoundedGfmExtension(markdown: string, charge: () => void): GfmExtension {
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
    charge,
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
  construct: typeof attention,
  sequenceType: SequenceTokenType,
  charge: () => void,
): typeof attention {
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
            charge();
          }
          return token;
        },
      };
      return tokenize.call(this, trackingEffects, ok, nok);
    },
  };
}

function withTableBound(construct: typeof attention, markdown: string): typeof attention {
  let remainingCells = GFM_TABLE_PARSE_MAX_CELLS;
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
              chargeTableWork(cells, cells);
            }
          } else if (tokenType === "tableDelimiterRow") {
            const delimiterCells = rowCellCount(markdown, token.start.offset, token.end.offset);
            const columns = Math.max(headerCells, delimiterCells);
            chargeTableWork(columns, columns * 2);
          } else if (tokenType === "tableHead") {
            inHeader = false;
          }
          return token;
        },
      };
      return tokenize.call(this, trackingEffects, ok, nok);
    },
  };

  function chargeTableWork(columns: number, cells: number): void {
    if (columns > GFM_TABLE_PARSE_MAX_COLUMNS || cells > remainingCells) {
      throw MARKDOWN_PARSE_LIMIT;
    }
    remainingCells -= cells;
  }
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
