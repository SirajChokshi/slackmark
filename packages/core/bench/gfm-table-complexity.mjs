import { performance } from "node:perf_hooks";

import remarkGfm from "remark-gfm";
import remarkParse from "remark-parse";
import { unified } from "unified";

import { convert, isGfmTableParseComplexityError, RemarkMarkdownParser } from "../dist/index.js";

const widths = process.argv.slice(2).map(Number);
const selectedWidths = widths.length > 0 ? widths : [128, 256, 512, 1024, 2048, 4096];
const warmups = 3;
const samples = 7;
const publicParser = new RemarkMarkdownParser();
const parserOptions = {
  enableMath: false,
  enableInlineMath: false,
  enableFrontmatter: false,
};

for (const width of selectedWidths) {
  if (!Number.isSafeInteger(width) || width < 4) {
    throw new Error(`width must be an integer of at least 4, got ${String(width)}`);
  }
}

for (const width of selectedWidths) {
  const bodyWide = bodyWideTable(width);
  const inputs = {
    bodyWide,
    narrow: narrowTable(bodyWide.length),
    plain: "x".repeat(bodyWide.length),
  };
  for (const [kind, markdown] of Object.entries(inputs)) {
    const upstreamParseMs = await measure(parseWithRemarkGfm, markdown);
    const parserRun =
      kind === "bodyWide" && width > 256 ? rejectWideWithSlackmark : parseWithSlackmark;
    const publicParserMs = await measure(parserRun, markdown);
    const convertMs = await measure(convert, markdown);
    process.stdout.write(
      `${JSON.stringify({
        width,
        kind,
        bytes: Buffer.byteLength(markdown),
        upstreamParseMs: Number(upstreamParseMs.toFixed(3)),
        publicParserMs: Number(publicParserMs.toFixed(3)),
        convertMs: Number(convertMs.toFixed(3)),
      })}\n`,
    );
  }
}

function bodyWideTable(width) {
  const row = (value) => `|${Array.from({ length: width }, () => value).join("|")}|`;
  return `|h|h|h|h|\n|-|-|-|-|\n${row("d")}`;
}

function narrowTable(bytes) {
  const prefix = "|h|h|h|h|\n|-|-|-|-|\n|d|d|d|";
  const suffix = "|";
  return `${prefix}${"x".repeat(bytes - prefix.length - suffix.length)}${suffix}`;
}

function parseWithRemarkGfm(markdown) {
  unified().use(remarkParse).use(remarkGfm).parse(markdown);
}

async function parseWithSlackmark(markdown) {
  await publicParser.parse(markdown, parserOptions);
}

async function rejectWideWithSlackmark(markdown) {
  try {
    await parseWithSlackmark(markdown);
  } catch (error) {
    if (!isGfmTableParseComplexityError(error)) {
      throw error;
    }
    return;
  }
  throw new Error("expected public parser complexity rejection");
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
