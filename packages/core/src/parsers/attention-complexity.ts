import { attention } from "micromark-core-commonmark";

import { brandErrorPrototype, hasErrorBrand } from "../errors.js";

/**
 * Maximum prior-attention candidate comparisons charged before micromark's
 * CommonMark resolver runs. This is T(1,999), the exact work charged by 2,000
 * close-capable attention sequences. Benchmarks on the CI reference machine
 * put both verified pathological families below 50 ms at this boundary.
 *
 * The threshold is deterministic; elapsed time is evidence for calibration,
 * never an input to parsing.
 */
export const ATTENTION_RESOLVER_WORK_MAX: number = 1_999_000;

type AttentionResolveAll = NonNullable<(typeof attention)["resolveAll"]>;
type AttentionEvents = Parameters<AttentionResolveAll>[0];
type AttentionContext = Parameters<AttentionResolveAll>[1];
const resolveAttention = attention.resolveAll as AttentionResolveAll;
const ATTENTION_PARSE_BUDGET_SENTINEL_BRAND = Symbol.for("slackmark.private.attentionParseBudget");

interface AttentionResolverWorkLedger {
  remainingCandidateComparisons: number;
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
  readonly observedCandidateComparisons: number;
  readonly candidateComparisonLimit: number;

  constructor(
    line: number,
    offset: number,
    observedCandidateComparisons: number,
    candidateComparisonLimit: number,
  ) {
    super(
      `Markdown attention resolver exceeds safety limit of ${String(candidateComparisonLimit)} candidate comparisons at line ${String(line)} (observed at least ${String(observedCandidateComparisons)})`,
    );
    this.name = "AttentionParseBudgetError";
    this.code = "attention_resolver_work_budget_exceeded";
    this.stage = "parse";
    this.retryable = false;
    this.line = line;
    this.offset = offset;
    this.observedCandidateComparisons = observedCandidateComparisons;
    this.candidateComparisonLimit = candidateComparisonLimit;
  }
}

/**
 * Replace micromark's attention construct through its extension API. The
 * canonical tokenizer still classifies containers and literal regions; this
 * wrapper charges a parse-local work ledger before delegating to the upstream
 * resolver. `RemarkMarkdownParser` creates a fresh extension for every parse.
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
  const budgetedAttention: typeof attention = {
    ...attention,
    name: "slackmarkAttentionBudget",
    resolveAll(events, context) {
      return resolveAllAttentionWithBudget(events, context, ledger);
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
  events: AttentionEvents,
  context: AttentionContext,
  ledger: AttentionResolverWorkLedger,
): AttentionEvents {
  // A close-capable token can inspect at most every prior attention sequence.
  // Charge that conservative upper bound before upstream resolution. Candidate
  // count is local to this invocation; the remaining ledger is parse-wide.
  let priorAttentionSequences = 0;
  for (const event of events) {
    const token = event[1];
    if (event[0] === "enter" && token.type === "attentionSequence") {
      if (Reflect.get(token, "_close") === true) {
        if (priorAttentionSequences > ledger.remainingCandidateComparisons) {
          throw new AttentionParseBudgetError(
            token.start.line,
            token.start.offset,
            ATTENTION_RESOLVER_WORK_MAX + 1,
            ATTENTION_RESOLVER_WORK_MAX,
          );
        }
        ledger.remainingCandidateComparisons -= priorAttentionSequences;
      }
      priorAttentionSequences += 1;
    }
  }
  return resolveAttention(events, context);
}
