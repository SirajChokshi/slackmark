import { convert, convertToMessages, validateBlocks } from "../../dist/index.js";

import { corpusCase, fnv1a, OPTION_SETS } from "./corpus.mjs";

const CASE_COUNT = 120;
const CORPUS_SEED_BASE = 0x5eed0000;
const MARKDOWN_LIMIT = 12_000;
const GRAPHEME_PROBES = [
  "a\u0301\u0327",
  "✊\uFE0F",
  "👍🏽",
  "🇺🇸",
  "1\uFE0F\u20E3",
  "👨‍👩‍👧‍👦",
  "👩🏽‍💻",
  "\r\n",
];

export async function runConformance() {
  const result = await convert("# Portable\n\n- [x] built artifact");
  validateBlocks(result.blocks);
  if (!result.text.includes("Portable") || !result.text.includes("built artifact")) {
    throw new Error(`Unexpected text fallback: ${JSON.stringify(result.text)}`);
  }
  if (result.receipts.length !== 0) {
    throw new Error("Portable conversion unexpectedly produced receipts");
  }
  const cases = await corpusDigests();
  const graphemeProbe = await graphemeBoundaryDigest();
  return {
    blocks: result.blocks.length,
    degradations: result.degradations.length,
    text: result.text,
    // One digest per case rather than one for the whole corpus: the caller can then
    // say *which* case diverged, which is the difference between a usable failure
    // and "something, somewhere, differs".
    cases,
    graphemeProbe,
    digest: fnv1a([...cases, graphemeProbe].join("\u0000")),
    // Reported rather than assumed by the caller, so the seed a divergence report
    // prints cannot drift from the seed the corpus actually used.
    seedBase: CORPUS_SEED_BASE,
  };
}

/**
 * Exercise Intl.Segmenter in every supported runtime at Slack's markdown limit.
 * The fixed cases cover every cluster form that has regressed independently of
 * the random corpus, plus the unavoidable over-limit-cluster fallback.
 */
async function graphemeBoundaryDigest() {
  const digests = [];
  for (const grapheme of GRAPHEME_PROBES) {
    for (let unitsInside = 1; unitsInside < grapheme.length; unitsInside += 1) {
      const prefix = "x".repeat(MARKDOWN_LIMIT - unitsInside);
      const markdown = `${prefix}${grapheme}z`;
      const result = await convertToMessages(markdown, {
        strategy: "markdown-block",
        overflow: "split",
      });
      const chunks = result.messages.flatMap((message) =>
        message.blocks.filter((block) => block.type === "markdown").map((block) => block.text),
      );
      assertGraphemeChunks(chunks, markdown);
      if (chunks[0] !== prefix) {
        throw new Error(`Markdown chunk bisected ${JSON.stringify(grapheme)}`);
      }
      digests.push(fnv1a(JSON.stringify(chunks)));
    }
  }

  const pathological = `a${"\u0301".repeat(MARKDOWN_LIMIT + 1)}`;
  const result = await convertToMessages(pathological, {
    strategy: "markdown-block",
    overflow: "split",
  });
  const chunks = result.messages.flatMap((message) =>
    message.blocks.filter((block) => block.type === "markdown").map((block) => block.text),
  );
  assertGraphemeChunks(chunks, pathological);
  digests.push(fnv1a(JSON.stringify(chunks)));
  return fnv1a(digests.join("\u0000"));
}

function assertGraphemeChunks(chunks, original) {
  if (chunks.join("") !== original) {
    throw new Error("Markdown grapheme chunks did not rejoin exactly");
  }
  if (chunks.some((chunk) => chunk.length > MARKDOWN_LIMIT)) {
    throw new Error("Markdown grapheme chunk exceeded slackmark's UTF-16 budget");
  }
}

/**
 * A digest per corpus case, covering every block, text fallback, degradation and
 * split message it produces. Identical input must give byte-identical output on
 * every runtime, so any difference here is a portability defect.
 */
async function corpusDigests() {
  const digests = [];
  for (let index = 0; index < CASE_COUNT; index += 1) {
    const markdown = corpusCase(CORPUS_SEED_BASE + index);
    const options = OPTION_SETS[index % OPTION_SETS.length];
    const single = await convert(markdown, options);
    validateBlocks(single.blocks);
    const multi = await convertToMessages(markdown, options);
    for (const message of multi.messages) {
      validateBlocks(message.blocks);
    }
    digests.push(
      fnv1a(
        JSON.stringify({
          blocks: single.blocks,
          text: single.text,
          degradations: single.degradations,
          messages: multi.messages,
        }),
      ),
    );
  }
  return digests;
}
