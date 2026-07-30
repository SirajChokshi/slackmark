import { attention } from "micromark-core-commonmark";
import { gfm } from "micromark-extension-gfm";

const ATTENTION_RESOLVER_WORK_MAX = 1_999_000;
const GFM_TABLE_PARSE_MAX_COLUMNS = 256;
const GFM_TABLE_PARSE_MAX_CELLS = 4096;

type AttentionTokenizer = (typeof attention)["tokenize"];
type AttentionTokenizeContext = ThisParameterType<AttentionTokenizer>;
type GfmExtension = ReturnType<typeof gfm>;

interface AttentionResolverWorkLedger {
  remainingCandidateComparisons: number;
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
 * Bound CommonMark attention resolver work after canonical token
 * classification. A close-capable sequence can inspect every prior sequence,
 * so charging that upper bound prevents the known quadratic families.
 */
export function createAttentionBudgetExtension(): {
  readonly text: {
    readonly 42: typeof attention;
    readonly 95: typeof attention;
  };
} {
  const ledger: AttentionResolverWorkLedger = {
    remainingCandidateComparisons: ATTENTION_RESOLVER_WORK_MAX,
  };
  const priorAttentionSequences = new WeakMap<AttentionTokenizeContext, number>();
  const tokenizeAttention = attention.tokenize;
  const budgetedAttention: typeof attention = {
    ...attention,
    name: "reactBlockKitAttentionBudget",
    tokenize(effects, ok, nok) {
      let attentionToken: ReturnType<typeof effects.exit> | undefined;
      const trackingEffects: typeof effects = {
        ...effects,
        exit(type) {
          const token = effects.exit(type);
          if (type === "attentionSequence") {
            attentionToken = token;
          }
          return token;
        },
      };
      return tokenizeAttention.call(
        this,
        trackingEffects,
        (code) => {
          const token = attentionToken;
          if (token !== undefined) {
            const prior = priorAttentionSequences.get(this) ?? 0;
            if (Reflect.get(token, "_close") === true) {
              chargeAttentionWork(prior, ledger);
            }
            priorAttentionSequences.set(this, prior + 1);
          }
          return ok(code);
        },
        nok,
      );
    },
  };
  return {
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
export function createBoundedGfmExtension(markdown: string): GfmExtension {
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
  return {
    ...extension,
    flow: {
      ...extension.flow,
      null: flowConstructs.map((construct, index) =>
        index === tableIndex ? boundedTable : construct,
      ),
    },
  };
}

export function isMarkdownWorkBudgetError(value: unknown): value is MarkdownWorkBudgetError {
  return value instanceof MarkdownWorkBudgetError;
}

function chargeAttentionWork(
  priorAttentionSequences: number,
  ledger: AttentionResolverWorkLedger,
): void {
  if (priorAttentionSequences > ledger.remainingCandidateComparisons) {
    throw new MarkdownWorkBudgetError();
  }
  ledger.remainingCandidateComparisons -= priorAttentionSequences;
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
