// Invariant fuzzing over the seeded grammar generator in
// test/helpers/markdown-generator.ts.
//
// Bounded and seeded so it can sit in the default suite: 60 documents x 4 option
// sets, each converted twice, ~1.4s. Nothing reads a clock, so a failure always
// reproduces from the seed in the message. `pnpm fuzz` runs these same
// invariants over a much wider seed space.
//
// Each invariant collects every violation and asserts the collection is empty,
// rather than failing on the first one: when a fuzz run breaks, the set of
// failing seeds is the useful output.
import { describe, expect, it } from "vitest";

import { MAX_BLOCKS_PER_MESSAGE, MESSAGE_TEXT_SAFETY_MAX_CHARS } from "../src/constants.js";
import {
  OperationShutdownError,
  RetrySafety,
  UploadPhase,
  UploadProcessing,
  convert,
  createConverter,
  isOperationError,
  type SlackMarkConverter,
} from "../src/index.js";
import type {
  BytesImage,
  ConvertOptions,
  ImageRenderer,
  OperationContext,
  RenderedImage,
  RenderRequest,
  SlackUploader,
  UploadReceipt,
} from "../src/types.js";
import { validateBlocks } from "../src/validate/validate-blocks.js";
import { generateMarkdown, mulberry32 } from "./helpers/markdown-generator.js";

/**
 * The deep campaign (`pnpm fuzz`) widens these; the defaults are what CI runs.
 * Both paths run identical assertions, so a campaign failure reproduces in the
 * normal suite by passing the same two numbers back.
 */
const SEED = envInt("SLACKMARK_FUZZ_SEED", 0xc0ffee);
const DOCUMENTS = envInt("SLACKMARK_FUZZ_DOCUMENTS", 60);

/** Enough failures to see the pattern, few enough to stay readable. */
const MAX_REPORTED = 10;
const OPERATION_FUZZ_MARKDOWN = [
  "```dot\ndigraph { a -> b }\n```",
  ...Array.from({ length: 55 }, (_value, index) => `# heading ${String(index)}`),
].join("\n\n");

const OPTION_SETS: ReadonlyArray<{ readonly name: string; readonly options: ConvertOptions }> = [
  { name: "defaults", options: {} },
  {
    name: "everything on",
    options: {
      capabilities: "latest",
      enableMath: true,
      enableInlineMath: true,
      enableFrontmatter: true,
    },
  },
  { name: "conservative", options: { capabilities: "conservative" } },
  { name: "split overflow", options: { capabilities: "latest", overflow: "split" } },
];

describe("fuzz invariants", () => {
  it("never throws; always valid ≤50 blocks; non-empty bounded text", async () => {
    const failures = new FailureLog();
    for (let index = 0; index < DOCUMENTS && !failures.full; index += 1) {
      const markdown = documentFor(index);
      for (const { name, options } of OPTION_SETS) {
        let result;
        try {
          result = await convert(markdown, options);
        } catch (err) {
          failures.add(index, name, markdown, `convert threw: ${String(err)}`);
          continue;
        }
        if (result.blocks.length > MAX_BLOCKS_PER_MESSAGE) {
          failures.add(index, name, markdown, `emitted ${String(result.blocks.length)} blocks`);
        }
        try {
          validateBlocks(result.blocks);
        } catch (err) {
          failures.add(index, name, markdown, `invalid blocks: ${String(err)}`);
        }
        if (result.text.length === 0) {
          failures.add(index, name, markdown, "fallback text was empty");
        }
        if (result.text.length > MESSAGE_TEXT_SAFETY_MAX_CHARS) {
          failures.add(index, name, markdown, `text was ${String(result.text.length)} chars`);
        }
      }
    }
    expect(failures.reported).toEqual([]);
  });

  it("is deterministic: the same input and options convert identically twice", async () => {
    const failures = new FailureLog();
    for (let index = 0; index < DOCUMENTS && !failures.full; index += 1) {
      const markdown = documentFor(index);
      for (const { name, options } of OPTION_SETS) {
        const first = JSON.stringify(await convert(markdown, options));
        const second = JSON.stringify(await convert(markdown, options));
        if (first !== second) {
          failures.add(index, name, markdown, "second conversion differed from the first");
        }
      }
    }
    expect(failures.reported).toEqual([]);
  });

  it("never loses a link or image URL without saying so", async () => {
    // Wherever a link or image ends up, either its URL reaches the output or a
    // degradation accounts for it. Silent omission is the bug.
    const wrappers: ReadonlyArray<(target: string) => string> = [
      (target) => target,
      (target) => `> ${target}`,
      (target) => `- ${target}`,
      (target) => `- [x] ${target}`,
      (target) => `# ${target}`,
      (target) => `**${target}**`,
      (target) => `| a |\n| --- |\n| ${target} |`,
      (target) => `> | a |\n> | --- |\n> | ${target} |`,
      (target) => `- item\n\n  > ${target}`,
      (target) => `see[^a]\n\n[^a]: ${target}`,
    ];
    const silent: string[] = [];
    for (const [index, wrap] of wrappers.entries()) {
      for (const kind of ["image", "link"] as const) {
        const url = `https://example.com/${kind}${String(index)}.png`;
        const target = kind === "image" ? `![alt](${url})` : `[label](${url})`;
        const markdown = wrap(target);
        const result = await convert(markdown);
        const reached = JSON.stringify(result.blocks).includes(url) || result.text.includes(url);
        const accounted = result.degradations.some((d) => d.from === url || d.nodeType === kind);
        if (!reached && !accounted) {
          silent.push(markdown);
        }
      }
    }
    expect(silent).toEqual([]);
  });

  it("keeps hostile renderer failures scoped to renderable nodes", async () => {
    const renderer = new ThrowingRenderer();
    const failures = new FailureLog();
    for (let index = 0; index < DOCUMENTS && !failures.full; index += 1) {
      const markdown = documentFor(index);
      let result;
      try {
        result = await convert(markdown, { enableMath: true, renderers: [renderer] });
      } catch (err) {
        failures.add(index, "throwing renderer", markdown, `escaped convert(): ${String(err)}`);
        continue;
      }
      if (result.blocks.length > MAX_BLOCKS_PER_MESSAGE) {
        failures.add(
          index,
          "throwing renderer",
          markdown,
          `emitted ${String(result.blocks.length)} blocks`,
        );
      }
      try {
        validateBlocks(result.blocks);
      } catch (err) {
        failures.add(index, "throwing renderer", markdown, `invalid blocks: ${String(err)}`);
      }
      if (result.text.length === 0) {
        failures.add(index, "throwing renderer", markdown, "fallback text was empty");
      }
    }
    expect(failures.reported).toEqual([]);
  });

  it("keeps concurrent operation boundaries, receipts, fallbacks, and splits isolated", async () => {
    const converter = createConverter();
    const cases = operationBoundaryCases();
    const outcomes = await Promise.all(
      cases.map((testCase, index) => runOperationBoundaryCase(converter, testCase, index)),
    );

    expect(outcomes.filter((outcome): outcome is string => outcome !== undefined)).toEqual([]);
  });
});

/**
 * One document per seed rather than one PRNG drawn down across the whole run, so
 * document N reproduces on its own instead of only as the Nth draw of a chain.
 */
function documentFor(index: number): string {
  return generateMarkdown(mulberry32(SEED + index));
}

/** Violations found so far, each carrying the command that reproduces it. */
class FailureLog {
  readonly reported: string[] = [];

  get full(): boolean {
    return this.reported.length >= MAX_REPORTED;
  }

  add(index: number, optionSet: string, markdown: string, what: string): void {
    if (this.full) {
      return;
    }
    this.reported.push(
      [
        what,
        `option set: ${optionSet}`,
        `reproduce: SLACKMARK_FUZZ_SEED=${String(SEED + index)} SLACKMARK_FUZZ_DOCUMENTS=1 pnpm --filter slackmark test fuzz`,
        `markdown: ${JSON.stringify(markdown.slice(0, 400))}`,
      ].join("\n"),
    );
  }
}

function envInt(name: string, fallback: number): number {
  const raw = process.env[name];
  if (raw === undefined || raw === "") {
    return fallback;
  }
  const parsed = Number(raw);
  if (!Number.isSafeInteger(parsed) || parsed < 1) {
    throw new Error(`${name} must be a positive integer, got ${raw}`);
  }
  return parsed;
}

class ThrowingRenderer implements ImageRenderer {
  readonly id: string;
  readonly output: "url";

  constructor() {
    this.id = "throwing";
    this.output = "url";
  }

  canRender(req: RenderRequest): boolean {
    return req.lang === "mermaid" || req.lang === "dot" || req.lang === "math";
  }

  render(_req: RenderRequest, _context: OperationContext): Promise<RenderedImage | null> {
    return Promise.reject(new Error("hostile renderer failure"));
  }
}

type FuzzBoundary = "render" | "upload";
type FuzzControl = "none" | "abort" | "deadline" | "shutdown";
type FuzzSettlement = "fulfill" | "reject";
type FuzzOverflow = "degrade" | "split";

interface OperationBoundaryCase {
  readonly boundary: FuzzBoundary;
  readonly control: FuzzControl;
  readonly settlement: FuzzSettlement;
  readonly overflow: FuzzOverflow;
}

function operationBoundaryCases(): OperationBoundaryCase[] {
  const cases: OperationBoundaryCase[] = [];
  for (const boundary of ["render", "upload"] as const) {
    for (const control of ["none", "abort", "deadline", "shutdown"] as const) {
      for (const settlement of ["fulfill", "reject"] as const) {
        for (const overflow of ["degrade", "split"] as const) {
          cases.push({ boundary, control, settlement, overflow });
        }
      }
    }
  }
  return cases;
}

async function runOperationBoundaryCase(
  converter: SlackMarkConverter,
  testCase: OperationBoundaryCase,
  index: number,
): Promise<string | undefined> {
  const controller = new AbortController();
  let deadlineMs = Number.POSITIVE_INFINITY;
  const context: OperationContext = {
    signal: controller.signal,
    get deadlineMs() {
      return deadlineMs;
    },
  };
  const endOperation = (): void => {
    if (testCase.control === "abort") {
      controller.abort();
    } else if (testCase.control === "deadline") {
      deadlineMs = 0;
    } else if (testCase.control === "shutdown") {
      controller.abort(new OperationShutdownError("fuzz_shutdown"));
    }
  };
  const receiptIds = receiptIdsFor(testCase, index);
  const renderer = new BoundaryRenderer(testCase, endOperation);
  const uploader = new BoundaryUploader(testCase, endOperation, receiptIds);
  const label = [testCase.boundary, testCase.control, testCase.settlement, testCase.overflow].join(
    "/",
  );

  try {
    const result = await converter.convertToMessagesWithContext(
      OPERATION_FUZZ_MARKDOWN,
      {
        overflow: testCase.overflow,
        renderers: [renderer],
        uploader: testCase.boundary === "upload" ? uploader : undefined,
      },
      context,
    );
    if (testCase.control !== "none") {
      return `${label}: unexpectedly fulfilled`;
    }
    const actualReceiptIds = result.receipts.map((receipt) => receipt.fileId);
    if (JSON.stringify(actualReceiptIds) !== JSON.stringify(receiptIds)) {
      return `${label}: receipts ${JSON.stringify(actualReceiptIds)}`;
    }
    if (
      (testCase.overflow === "split" && result.messages.length < 2) ||
      (testCase.overflow === "degrade" && result.messages.length !== 1)
    ) {
      return `${label}: emitted ${String(result.messages.length)} messages`;
    }
    for (const message of result.messages) {
      validateBlocks(message.blocks);
    }
    if (testCase.settlement === "reject") {
      const expectedCode = testCase.boundary === "render" ? "renderer_failed" : "upload_failed";
      if (!result.degradations.some((item) => item.details?.code === expectedCode)) {
        return `${label}: missing ${expectedCode} fallback`;
      }
    }
    return undefined;
  } catch (error) {
    if (testCase.control === "none") {
      return `${label}: unexpectedly rejected with ${String(error)}`;
    }
    if (!isOperationError(error)) {
      return `${label}: rejected with non-operation error ${String(error)}`;
    }
    const expectedCode = operationCodeFor(testCase.control);
    if (error.code !== expectedCode) {
      return `${label}: rejected with ${error.code}, expected ${expectedCode}`;
    }
    const settledReceiptIds = (await error.settledReceipts).map((receipt) => receipt.fileId);
    if (JSON.stringify(settledReceiptIds) !== JSON.stringify(receiptIds)) {
      return `${label}: settled receipts ${JSON.stringify(settledReceiptIds)}`;
    }
    return undefined;
  }
}

class BoundaryRenderer implements ImageRenderer {
  readonly id: string;
  readonly output: "both";
  private readonly testCase: OperationBoundaryCase;
  private readonly endOperation: () => void;

  constructor(testCase: OperationBoundaryCase, endOperation: () => void) {
    this.id = "boundary";
    this.output = "both";
    this.testCase = testCase;
    this.endOperation = endOperation;
  }

  canRender(request: RenderRequest): boolean {
    return request.lang === "dot";
  }

  async render(_request: RenderRequest, _context: OperationContext): Promise<RenderedImage | null> {
    await Promise.resolve();
    if (this.testCase.boundary === "render") {
      this.endOperation();
      if (this.testCase.settlement === "reject") {
        throw new Error("renderer boundary failure");
      }
      return { kind: "url", imageUrl: "https://example.test/rendered.png" };
    }
    return imageBytes();
  }
}

class BoundaryUploader implements SlackUploader {
  private readonly testCase: OperationBoundaryCase;
  private readonly endOperation: () => void;
  private readonly receiptIds: ReadonlyArray<string>;

  constructor(
    testCase: OperationBoundaryCase,
    endOperation: () => void,
    receiptIds: ReadonlyArray<string>,
  ) {
    this.testCase = testCase;
    this.endOperation = endOperation;
    this.receiptIds = receiptIds;
  }

  async upload(
    _image: BytesImage,
    _context: OperationContext,
  ): Promise<{ readonly fileId: string; readonly receipt: UploadReceipt }> {
    await Promise.resolve();
    this.endOperation();
    const receipts = this.receiptIds.map(uploadReceipt);
    const first = receipts[0];
    if (first === undefined) {
      throw new Error("Upload fuzz case has no receipt");
    }
    if (this.testCase.settlement === "reject") {
      throw Object.assign(new Error("uploader boundary failure"), { receipts });
    }
    return { fileId: first.fileId ?? "", receipt: first };
  }
}

function receiptIdsFor(testCase: OperationBoundaryCase, index: number): ReadonlyArray<string> {
  if (testCase.boundary !== "upload") {
    return [];
  }
  const suffix = String(index + 1).padStart(3, "0");
  return testCase.settlement === "reject" ? [`FA${suffix}`, `FB${suffix}`] : [`F${suffix}`];
}

function uploadReceipt(fileId: string): UploadReceipt {
  return {
    kind: "upload",
    provider: "fuzz",
    phase: UploadPhase.Completed,
    fileId,
    shared: false,
    processing: UploadProcessing.NotRequested,
    retrySafety: RetrySafety.Never,
  };
}

function imageBytes(): BytesImage {
  return {
    kind: "bytes",
    data: new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]),
    mimeType: "image/png",
    filename: "fuzz.png",
  };
}

function operationCodeFor(control: Exclude<FuzzControl, "none">): string {
  if (control === "abort") {
    return "operation_aborted";
  }
  if (control === "deadline") {
    return "operation_deadline_exceeded";
  }
  return "operation_shutdown";
}
