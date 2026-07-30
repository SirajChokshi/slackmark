import { attention } from "micromark-core-commonmark";
import { gfm } from "micromark-extension-gfm";

import { MARKDOWN_DELIMITER_SEQUENCE_MAX } from "../constants.js";

const GFM_TABLE_PARSE_MAX_COLUMNS = 256;
const GFM_TABLE_PARSE_MAX_CELLS = 4_096;
const MARKDOWN_PARSE_LIMIT = Symbol("markdownParseLimit");

type GfmExtension = ReturnType<typeof gfm>;

/**
 * Count canonical delimiter sequences while their tokenizers run. Exceeding
 * the ceiling stops parsing before micromark gives the event list to its
 * attention and strikethrough resolvers.
 */
export function createBoundedMarkdownExtensions(
  markdown: string,
): readonly [GfmExtension, GfmExtension] {
  let delimiterSequences = 0;
  const chargeDelimiterSequence = (): void => {
    delimiterSequences += 1;
    if (delimiterSequences > MARKDOWN_DELIMITER_SEQUENCE_MAX) {
      throw MARKDOWN_PARSE_LIMIT;
    }
  };

  return [
    createAttentionLimitExtension(chargeDelimiterSequence),
    createBoundedGfmExtension(markdown, chargeDelimiterSequence),
  ];
}

export function isMarkdownWorkBudgetError(value: unknown): boolean {
  return value === MARKDOWN_PARSE_LIMIT;
}

function createAttentionLimitExtension(charge: () => void): GfmExtension {
  const boundedAttention = createSequenceLimitedConstruct(attention, "attentionSequence", charge);
  return {
    insideSpan: { null: [boundedAttention] },
    text: {
      42: boundedAttention,
      95: boundedAttention,
    },
  };
}

/**
 * Keep the existing table tokenizer guard. Valid tables are charged before
 * GFM performs its event-editing resolution, while code and literal pipes do
 * not enter this construct.
 */
function createBoundedGfmExtension(markdown: string, charge: () => void): GfmExtension {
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
  if (strikeConstruct?.tokenize === undefined || !Array.isArray(insideSpanConstructs)) {
    throw new Error("The canonical GFM strikethrough tokenizer is unavailable");
  }

  let remainingTableCells = GFM_TABLE_PARSE_MAX_CELLS;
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
          if (type === "tableHead") {
            inHeader = true;
          }
          return token;
        },
        exit(type) {
          const token = effects.exit(type);
          if (type === "tableRow") {
            const cells = rowCellCount(markdown, token.start.offset, token.end.offset);
            if (inHeader) {
              headerCells = cells;
            } else {
              chargeTableWork(cells, cells);
            }
          } else if (type === "tableDelimiterRow") {
            const delimiterCells = rowCellCount(markdown, token.start.offset, token.end.offset);
            const columns = Math.max(headerCells, delimiterCells);
            chargeTableWork(columns, columns * 2);
          } else if (type === "tableHead") {
            inHeader = false;
          }
          return token;
        },
      };
      return tokenizeTable.call(this, trackingEffects, ok, nok);
    },
  };
  const boundedStrikethrough = createSequenceLimitedConstruct(
    strikeConstruct,
    "strikethroughSequenceTemporary",
    charge,
  );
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

  function chargeTableWork(columns: number, cells: number): void {
    if (columns > GFM_TABLE_PARSE_MAX_COLUMNS || cells > remainingTableCells) {
      throw MARKDOWN_PARSE_LIMIT;
    }
    remainingTableCells -= cells;
  }
}

function createSequenceLimitedConstruct(
  construct: typeof attention,
  sequenceType: "attentionSequence" | "strikethroughSequenceTemporary",
  charge: () => void,
): typeof attention {
  const tokenize = construct.tokenize;
  if (tokenize === undefined) {
    throw new Error("The canonical delimiter tokenizer is unavailable");
  }
  return {
    ...construct,
    tokenize(effects, ok, nok) {
      let emittedSequence = false;
      const trackingEffects: typeof effects = {
        ...effects,
        exit(type) {
          const token = effects.exit(type);
          if (type === sequenceType) {
            emittedSequence = true;
          }
          return token;
        },
      };
      return tokenize.call(
        this,
        trackingEffects,
        (code) => {
          if (emittedSequence) {
            charge();
          }
          return ok(code);
        },
        nok,
      );
    },
  };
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
