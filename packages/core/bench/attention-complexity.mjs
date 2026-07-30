import { performance } from "node:perf_hooks";

import remarkGfm from "remark-gfm";
import remarkParse from "remark-parse";
import { unified } from "unified";

import { convertToMessages } from "../dist/index.js";

const requestedSizes = process.argv.slice(2).map(Number);
const selectedSizes = requestedSizes.length > 0 ? requestedSizes : [1_000, 2_000, 4_000, 8_000];
const attentionSequencesAtWorkLimit = 2_000;
const resolverWorkLimit = candidateComparisonUpperBound(attentionSequencesAtWorkLimit);
const warmups = 2;
const samples = 5;
const shapes = {
  alternating: alternatingDelimiters,
  closeOnly: closeOnlyAttention,
};

for (const size of selectedSizes) {
  if (!Number.isSafeInteger(size) || size < 2) {
    throw new Error(`size must be an integer of at least 2, got ${String(size)}`);
  }
}

for (const [shape, sourceForSequenceCount] of Object.entries(shapes)) {
  for (const size of selectedSizes) {
    const markdown = sourceForSequenceCount(size);
    const resolverWorkUpperBound = candidateComparisonUpperBound(size);
    const shouldBeBounded = resolverWorkUpperBound > resolverWorkLimit;
    const result = await convertWithSlackmark(markdown);
    const bounded = result.degradations.some(
      (degradation) => degradation.details?.code === "attention_resolver_work_budget_exceeded",
    );
    if (bounded !== shouldBeBounded) {
      throw new Error(
        `${shape} size ${String(size)} bounded=${String(bounded)}, expected ${String(shouldBeBounded)} for ${String(resolverWorkUpperBound)} candidate comparisons`,
      );
    }
    if (bounded && emittedMarkdown(result) !== markdown) {
      throw new Error(`${shape} size ${String(size)} did not preserve source across split output`);
    }

    const upstreamParseMs = await measure(parseWithRemarkGfm, markdown);
    const convertMs = await measure(convertWithSlackmark, markdown);
    process.stdout.write(
      `${JSON.stringify({
        shape,
        attentionSequences: size,
        bytes: Buffer.byteLength(markdown),
        resolverWorkUpperBound,
        bounded,
        upstreamParseMs: Number(upstreamParseMs.toFixed(3)),
        convertMs: Number(convertMs.toFixed(3)),
      })}\n`,
    );
  }
}

function alternatingDelimiters(length) {
  return Array.from({ length }, (_value, index) => (index % 2 === 0 ? "*" : "_")).join("");
}

function closeOnlyAttention(sequenceCount) {
  return "a* ".repeat(sequenceCount);
}

function candidateComparisonUpperBound(attentionSequenceCount) {
  return (attentionSequenceCount * (attentionSequenceCount - 1)) / 2;
}

function parseWithRemarkGfm(markdown) {
  unified().use(remarkParse).use(remarkGfm).parse(markdown);
}

function convertWithSlackmark(markdown) {
  return convertToMessages(markdown, { overflow: "split" });
}

function emittedMarkdown(result) {
  return result.messages
    .flatMap((message) =>
      message.blocks.map((block) => (block.type === "markdown" ? block.text : "")),
    )
    .join("");
}

async function measure(run, markdown) {
  for (let index = 0; index < warmups; index += 1) {
    await run(markdown);
  }
  const timings = [];
  for (let index = 0; index < samples; index += 1) {
    const start = performance.now();
    await run(markdown);
    timings.push(performance.now() - start);
  }
  timings.sort((a, b) => a - b);
  return timings[Math.floor(timings.length / 2)];
}
