import { convert, convertToMessages, validateBlocks } from "../../dist/index.js";

import { corpusCase, fnv1a, OPTION_SETS } from "./corpus.mjs";

const CASE_COUNT = 120;
const CORPUS_SEED_BASE = 0x5eed0000;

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
  return {
    blocks: result.blocks.length,
    degradations: result.degradations.length,
    text: result.text,
    // One digest per case rather than one for the whole corpus: the caller can then
    // say *which* case diverged, which is the difference between a usable failure
    // and "something, somewhere, differs".
    cases,
    digest: fnv1a(cases.join("\u0000")),
    // Reported rather than assumed by the caller, so the seed a divergence report
    // prints cannot drift from the seed the corpus actually used.
    seedBase: CORPUS_SEED_BASE,
  };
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
