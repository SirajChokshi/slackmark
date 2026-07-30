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

type AttentionTokenizer = (typeof attention)["tokenize"];
type AttentionTokenizeContext = ThisParameterType<AttentionTokenizer>;
const tokenizeAttention = attention.tokenize;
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
 * wrapper charges a parse-local work ledger after canonical classification and
 * before the eventual upstream resolver. `RemarkMarkdownParser` creates a
 * fresh extension for every parse.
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
  const budgetedAttention: typeof attention = {
    ...attention,
    name: "slackmarkAttentionBudget",
    tokenize(effects, ok, nok) {
      const context = this;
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
        context,
        trackingEffects,
        function afterCanonicalClassification(code) {
          const token = attentionToken;
          if (token !== undefined) {
            const prior = priorAttentionSequences.get(context) ?? 0;
            if (Reflect.get(token, "_close") === true) {
              chargeCandidateComparisons(token, prior, ledger);
            }
            priorAttentionSequences.set(context, prior + 1);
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

export function isAttentionParseBudgetError(value: unknown): value is AttentionParseBudgetError {
  return hasErrorBrand(value, ATTENTION_PARSE_BUDGET_SENTINEL_BRAND);
}

function chargeCandidateComparisons(
  token: NonNullable<ReturnType<Parameters<AttentionTokenizer>[0]["exit"]>>,
  priorAttentionSequences: number,
  ledger: AttentionResolverWorkLedger,
): void {
  // One tokenizer context produces one attention resolver invocation. A
  // close-capable token can inspect at most every prior attention sequence in
  // that context, while the remaining ledger spans the complete parse.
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
