import type { Root } from "mdast";
import { performance } from "node:perf_hooks";

import { describe, expect, it } from "vitest";

import {
  convert,
  createConverter,
  DeterministicPlainTextRenderer,
  RemarkMarkdownParser,
  type Block,
  type MarkdownParser,
  type ParserOptions,
  type PlainTextRenderer,
} from "../../src/index.js";

const IMAGE_URL = "https://example.com/diagram.png";
const USER_ENTITY = "<@U012AB3CD>";
const CHANNEL_ENTITY = "<#C123ABC456>";
const RENDERER = new DeterministicPlainTextRenderer();
const LINK_URL = "https://e.test";

describe("notification markdown projection", () => {
  it.each([
    ["checked", String.raw`- [x] \*literal\*`, "- [x] *literal*"],
    ["unchecked", String.raw`- [ ] \_literal\_`, "- [ ] _literal_"],
    [
      "adjacent escaped punctuation",
      String.raw`- [ ] \*\_literal\_\* and path\\tail`,
      String.raw`- [ ] *_literal_* and path\tail`,
    ],
  ])("uses decoded task AST values for %s", async (_name, source, expected) => {
    const result = await convert(source);

    expect(result.blocks).toEqual([{ type: "markdown", text: source }]);
    expect(result.text).toBe(expected);
  });

  it("projects an escaped image opener using canonical CommonMark nodes", async () => {
    const source = String.raw`- [ ] \![alt](${LINK_URL}/image.png)`;
    const result = await convert(source);

    expect(result.blocks).toEqual([{ type: "markdown", text: source }]);
    expect(result.text).toBe("- [ ] !alt");
  });

  it("uses decoded link labels rather than raw source slices", async () => {
    const result = await convert(`- [ ] [AT&amp;T](${LINK_URL})`);

    expect(result.blocks).toEqual([{ type: "markdown", text: `- [ ] [AT&T](${LINK_URL})` }]);
    expect(result.text).toBe("- [ ] AT&T");
  });

  it.each([1, 2, 3, 4])(
    "preserves %i trailing backslashes in task inline code",
    async (backslashCount) => {
      const backslashes = "\\".repeat(backslashCount);
      const source = `- [ ] \`code${backslashes}\``;
      const result = await convert(source);

      expect(result.blocks).toEqual([{ type: "markdown", text: source }]);
      expect(result.text).toBe(`- [ ] code${backslashes}`);
    },
  );

  it.each([
    ["a nested image inside a link", `[outer ![inner](x)](${LINK_URL})`, "outer inner"],
    ["a nested image", "![outer ![inner](x)](y)", "outer inner"],
    ["a nested link deactivating its outer opener", `[outer [inner](x)](y)`, "[outer inner](y)"],
  ])("projects %s from the existing AST", async (_name, content, expected) => {
    const result = await convert(`- [ ] ${content}`);

    expect(result.text).toBe(`- [ ] ${expected}`);
  });

  it("does not treat brackets in code, destinations, or definitions as a projection cap", async () => {
    const brackets = "[".repeat(300);
    const source = [
      `- [ ] \`${brackets}\` [destination](<${LINK_URL}/${brackets}>) [reference][ref]`,
      "",
      `[ref]: <${LINK_URL}/${brackets}> "title ${brackets}"`,
    ].join("\n");
    const result = await convert(source);

    expect(result.text).toBe(`- [ ] ${brackets} destination reference`);
    expect(result.text).not.toContain(LINK_URL);
  });

  it("does not treat brackets in HTML as a projection cap", async () => {
    const brackets = "[".repeat(300);
    const source = `- [ ] <span data-value="${brackets}">html</span> [label](${LINK_URL})`;
    const result = await convert(source);

    expect(result.text).toBe(
      `- [ ] <span data-value="${brackets}">html</span> label`,
    );
    expect(result.text).not.toContain(LINK_URL);
  });

  it.each([
    ["escaped closing bracket", String.raw`right \] bracket`, "right ] bracket"],
    [
      "escaped brackets and backslash",
      String.raw`left \[middle\] path\\tail`,
      String.raw`left [middle] path\tail`,
    ],
    ["empty alt text", "", ""],
  ])("projects %s from an image without its syntax or URL", (_name, alt, expected) => {
    const projected = RENDERER.render(`before ![${alt}](${IMAGE_URL}) after`);

    expect(projected).toBe(`before ${expected} after`.replace(/\s+/g, " "));
    expect(projected).not.toContain(IMAGE_URL);
    expect(projected).not.toContain("![");
  });

  it("matches the non-task image control after task serialization", async () => {
    const altSource = String.raw`left \[middle\] path\\tail`;
    const expectedAlt = String.raw`left [middle] path\tail`;
    const task = await convert(`- [ ] ![${altSource}](${IMAGE_URL})`);
    const control = await convert(`![${altSource}](${IMAGE_URL})`);

    expect(task.blocks).toEqual([
      {
        type: "markdown",
        text: `- [ ] ![${altSource}](${IMAGE_URL})`,
      },
    ]);
    expect(task.text).toBe(`- [ ] ${expectedAlt}`);
    expect(control.text).toBe(expectedAlt);
  });

  const INLINE_CODE_CASES: ReadonlyArray<readonly [string, string]> = [
    [`\`${USER_ENTITY} *_literal_*\``, `${USER_ENTITY} *_literal_*`],
    [`\`\` \`${USER_ENTITY} *_literal_*\` \`\``, `\`${USER_ENTITY} *_literal_*\``],
    [
      `\`\`\` \`\`${CHANNEL_ENTITY} *_literal_*\`\` \`\`\``,
      `\`\`${CHANNEL_ENTITY} *_literal_*\`\``,
    ],
    ["```` ```<!here> *_literal_*``` ````", "```<!here> *_literal_*```"],
  ];

  it.each(INLINE_CODE_CASES)(
    "preserves an inline code body delimited by varying backtick runs: %s",
    (source, expected) => {
      expect(RENDERER.render(source)).toBe(expected);
    },
  );

  it.each(INLINE_CODE_CASES)(
    "matches the non-task inline-code control after task serialization: %s",
    async (source, expected) => {
      const task = await convert(`- [ ] ${source}`, { capabilities: "latest" });
      const control = await convert(source, { capabilities: "latest" });

      expect(task.blocks).toEqual([{ type: "markdown", text: `- [ ] ${source}` }]);
      expect(task.text).toBe(`- [ ] ${expected}`);
      expect(control.text).toBe(expected);
    },
  );

  const FENCED_CODE_CASES: ReadonlyArray<
    readonly [name: string, marker: "`" | "~", length: number, body: string, newline: "\n" | "\r\n"]
  > = [
    ["triple backticks", "`", 3, `${USER_ENTITY} *_literal_*`, "\n"],
    ["four backticks around only three", "`", 4, "```", "\n"],
    ["four backticks around three", "`", 4, `before \`\`\` ${USER_ENTITY} *_literal_*`, "\n"],
    [
      "five backticks around four with CRLF",
      "`",
      5,
      `before \`\`\`\` ${CHANNEL_ENTITY} ~literal~`,
      "\r\n",
    ],
    ["triple tildes", "~", 3, `${USER_ENTITY} *_literal_*`, "\n"],
    ["four tildes around only three", "~", 4, "~~~", "\n"],
    ["four tildes around three", "~", 4, `before ~~~ ${USER_ENTITY} *_literal_*`, "\n"],
    ["five tildes around four with CRLF", "~", 5, `before ~~~~ <!here> ~literal~`, "\r\n"],
  ];

  it.each(FENCED_CODE_CASES)(
    "preserves %s and omits its info string",
    (_name, marker, length, body, newline) => {
      const fence = marker.repeat(length);
      const source = `${fence}text${newline}${body}${newline}${fence}`;

      expect(RENDERER.render(source)).toBe(body);
    },
  );

  it.each(FENCED_CODE_CASES)(
    "matches the non-task fenced-code control for %s",
    async (_name, marker, length, body, newline) => {
      const fence = marker.repeat(length);
      const control = await convert(`${fence}text${newline}${body}${newline}${fence}`);
      const task = await convert(
        `- [ ] lead${newline}${newline}  ${fence}text${newline}  ${body}${newline}  ${fence}`,
        { capabilities: "latest" },
      );

      expect(task.text).toBe(`- [ ] lead ${body}`);
      expect(control.text).toBe(body);
    },
  );

  it("expands Slack entities outside code and keeps them literal inside code", () => {
    expect(RENDERER.render(`outside ${USER_ENTITY}; code \`${USER_ENTITY}\``)).toBe(
      `outside @U012AB3CD; code ${USER_ENTITY}`,
    );
  });

  it.each([
    [
      "an incomplete image",
      String.raw`broken ![alt \] text](https://example.com/image.png`,
      "broken ![alt ] text](https://example.com/image.png",
    ],
    ["an unmatched inline fence", `broken \`${USER_ENTITY} *literal*`, "broken @U012AB3CD literal"],
    [
      "an unclosed backtick fence",
      `\`\`\`\`text\r\n${USER_ENTITY} *literal*`,
      `${USER_ENTITY} *literal*`,
    ],
    ["an unclosed tilde fence", `~~~~text\n${USER_ENTITY} *literal*`, `${USER_ENTITY} *literal*`],
  ])("handles malformed Markdown without over-consuming: %s", (_name, source, expected) => {
    expect(RENDERER.render(source)).toBe(expected);
  });

  it("is deterministic over long malformed delimiter runs", () => {
    const sources = [
      "`".repeat(12_000),
      `prefix ${Array.from({ length: 256 }, (_, index) => "`".repeat(index + 1)).join("x")}`,
      `![${String.raw`\]`.repeat(4_000)}`,
      "![alt](".repeat(2_000),
      `${"~".repeat(4_000)}\r\n${USER_ENTITY} *_literal_*`,
    ];

    for (const source of sources) {
      expect(RENDERER.render(source)).toBe(RENDERER.render(source));
    }
  });

  it("invokes the configured parser exactly once on normal conversion", async () => {
    const parser = new CountingParser();
    const converter = createConverter({ parser });

    const result = await converter.convert(String.raw`- [ ] \*literal\*`);

    expect(parser.calls).toBe(1);
    expect(result.text).toBe("- [ ] *literal*");
  });

  it("does not invoke the configured parser for markdown-block strategy", async () => {
    const parser = new CountingParser();
    const converter = createConverter({
      parser,
      strategy: "markdown-block",
    });

    const result = await converter.convert(String.raw`- [ ] \*literal\*`);

    expect(parser.calls).toBe(0);
    expect(result.text).toBe("- [ ] *literal*");
  });

  it("keeps markdown-block projection linear on fake indented fences", async () => {
    const converter = createConverter({ strategy: "markdown-block" });
    const measureMedian = async (nesting: number): Promise<number> => {
      const malformed = "[".repeat(nesting) + "x" + "](a".repeat(nesting);
      const source = `    \`\`\`\n${malformed}\n    \`\`\``;
      const projected = (await converter.convert(source)).text;
      expect(projected.length).toBeGreaterThan(0);
      expect((await converter.convert(source)).text).toBe(projected);
      const samples: number[] = [];
      for (let sample = 0; sample < 3; sample += 1) {
        const started = performance.now();
        await converter.convert(source);
        samples.push(performance.now() - started);
      }
      samples.sort((left, right) => left - right);
      return samples[1] ?? Number.POSITIVE_INFINITY;
    };

    const smaller = await measureMedian(1_500);
    const doubled = await measureMedian(2_980);

    expect(doubled).toBeLessThan(smaller * 3.25 + 10);
  });

  it("observes timeout immediately after the inherited synchronous parser work", async () => {
    const parser = new BlockingParser(20);
    const renderer = new RecordingPlainTextRenderer();
    const converter = createConverter({ parser, plainText: renderer });

    await expect(converter.convert("- [ ] task", { timeoutMs: 1 })).rejects.toMatchObject({
      name: "OperationDeadlineExceededError",
      stage: "parse",
    });
    expect(parser.calls).toBe(1);
    expect(renderer.renderCalls).toBe(0);
    expect(renderer.renderFromBlocksCalls).toBe(0);
  });

  it("honors an injected PlainTextRenderer for generated markdown blocks", async () => {
    const renderer = new RecordingPlainTextRenderer();
    const converter = createConverter({ plainText: renderer });
    const source = String.raw`- [ ] \*literal\*`;

    const result = await converter.convert(source);

    expect(result.blocks).toEqual([{ type: "markdown", text: source }]);
    expect(result.text).toBe("custom block projection");
    expect(renderer.renderCalls).toBe(0);
    expect(renderer.renderFromBlocksCalls).toBe(1);
    expect(renderer.blocks).toEqual([result.blocks]);
  });

  it("keeps source-node projections attached across message splitting", async () => {
    const source = Array.from(
      { length: 26 },
      (_, index) => String.raw`- [ ] \*task ${String(index)}\*` + "\n\n---",
    ).join("\n\n");
    const converter = createConverter();

    const result = await converter.convertToMessages(source, {
      capabilities: "latest",
      overflow: "split",
    });

    expect(result.messages).toHaveLength(2);
    expect(result.messages.flatMap((message) => message.blocks)).toHaveLength(52);
    expect(result.messages.map((message) => message.text).join("\n")).not.toContain(String.raw`\*`);
    expect(result.messages.map((message) => message.text).join("\n")).toContain("*task 25*");
  });
});

class CountingParser implements MarkdownParser {
  calls = 0;
  private readonly parser = new RemarkMarkdownParser();

  parse(markdown: string, options: ParserOptions): Promise<Root> {
    this.calls += 1;
    return this.parser.parse(markdown, options);
  }
}

class BlockingParser implements MarkdownParser {
  calls = 0;
  private readonly delayMs: number;
  private readonly parser = new RemarkMarkdownParser();

  constructor(delayMs: number) {
    this.delayMs = delayMs;
  }

  parse(markdown: string, options: ParserOptions): Promise<Root> {
    this.calls += 1;
    const deadline = performance.now() + this.delayMs;
    while (performance.now() < deadline) {
      // The default remark parser is synchronous too; a timeout can only be
      // observed once that inherited work returns to the converter.
    }
    return this.parser.parse(markdown, options);
  }
}

class RecordingPlainTextRenderer implements PlainTextRenderer {
  readonly blocks: Array<ReadonlyArray<Block>> = [];
  renderCalls = 0;
  renderFromBlocksCalls = 0;

  render(_markdown: string): string {
    this.renderCalls += 1;
    return "custom markdown projection";
  }

  renderFromBlocks(blocks: ReadonlyArray<Block>): string {
    this.renderFromBlocksCalls += 1;
    this.blocks.push(blocks);
    return "custom block projection";
  }
}
