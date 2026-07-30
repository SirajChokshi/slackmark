import type { BlockContent, Root, RootContent } from "mdast";
import { performance } from "node:perf_hooks";

import { describe, expect, it } from "vitest";

import {
  convert,
  createConverter,
  DeterministicPlainTextRenderer,
  GfmTableParseComplexityError,
  RemarkMarkdownParser,
  type Block,
  type Candidate,
  type ConversionContext,
  type MarkdownParser,
  type NodeAdapter,
  type ParserOptions,
  type PlainTextRenderer,
} from "../../src/index.js";

const IMAGE_URL = "https://example.com/diagram.png";
const USER_ENTITY = "<@U012AB3CD>";
const CHANNEL_ENTITY = "<#C123ABC456>";
const RENDERER = new DeterministicPlainTextRenderer();
const LINK_URL = "https://e.test";
const IMAGE_ESCAPE_CASES: ReadonlyArray<readonly [source: string, expected: string]> = [
  [String.raw`\![alt](https://e.test/image.png)`, "!alt"],
  [String.raw`\\![alt](https://e.test/image.png)`, String.raw`\alt`],
  [String.raw`\\\![alt](https://e.test/image.png)`, String.raw`\!alt`],
];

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

  it.each(IMAGE_ESCAPE_CASES)(
    "projects image opener escape parity from canonical CommonMark nodes: %s",
    async (content, expected) => {
      const source = `- [ ] ${content}`;
      const result = await convert(source);

      expect(result.blocks).toEqual([{ type: "markdown", text: source }]);
      expect(result.text).toBe(`- [ ] ${expected}`);
    },
  );

  it("keeps unknown task-item nodes readable without replacing successful blocks", async () => {
    const converter = createConverter({ parser: new FutureTaskNodeParser() });

    const result = await converter.convert("ignored");

    expect(result.blocks).toEqual([
      {
        type: "markdown",
        text: "- [ ] known\n\n  future readable",
      },
    ]);
    expect(result.text).toBe("- [ ] known future readable");
    expect(result.degradations).toEqual([
      {
        nodeType: "listItem",
        from: "futureBlock",
        to: "text",
        reason: "Unsupported task item block flattened into markdown text",
        path: "root[0]",
      },
    ]);
  });

  it("keeps successful task blocks when a future node contains a cycle", async () => {
    const cyclic: FutureNode = { type: "futureBlock", children: [] };
    cyclic.children?.push({ type: "text", value: "cycle" }, cyclic, {
      type: "text",
      value: "safe",
    });
    const converter = createConverter({ parser: new FutureTaskNodeParser(cyclic) });

    const result = await converter.convert("ignored");

    expect(result.blocks).toEqual([
      {
        type: "markdown",
        text: "- [ ] known\n\n  cycle safe",
      },
    ]);
    expect(result.text).toBe("- [ ] known cycle safe");
    expect(result.degradations).not.toContainEqual(
      expect.objectContaining({ nodeType: "document", to: "section" }),
    );
  });

  it("projects a 20k-deep future node without document fallback", async () => {
    let future: FutureNode = { type: "text", value: "deep readable" };
    for (let depth = 0; depth < 20_000; depth += 1) {
      future = { type: "futureBlock", children: [future] };
    }
    const converter = createConverter({ parser: new FutureTaskNodeParser(future) });

    const result = await converter.convert("ignored");

    expect(result.blocks).toEqual([
      {
        type: "markdown",
        text: "- [ ] known\n\n  deep readable",
      },
    ]);
    expect(result.text).toBe("- [ ] known deep readable");
    expect(result.degradations).not.toContainEqual(
      expect.objectContaining({ nodeType: "document", to: "section" }),
    );
  });

  it("keeps future-node entity text literal and separates readable siblings", async () => {
    const future: FutureNode = {
      type: "futureBlock",
      children: [
        { type: "text", value: "hello" },
        { type: "text", value: USER_ENTITY },
        { type: "text", value: "world" },
      ],
    };
    const converter = createConverter({ parser: new FutureTaskNodeParser(future) });

    const result = await converter.convert("ignored");

    expect(result.blocks).toEqual([
      {
        type: "markdown",
        text: "- [ ] known\n\n  hello &lt;@U012AB3CD&gt; world",
      },
    ]);
    expect(result.text).toBe(`- [ ] known hello ${USER_ENTITY} world`);
  });

  it("does not let an empty future-node value hide readable children", async () => {
    const converter = createConverter({
      parser: new FutureTaskNodeParser({
        type: "futureBlock",
        value: "",
        children: [{ type: "text", value: "child readable" }],
      }),
    });

    const result = await converter.convert("ignored");

    expect(result.blocks).toEqual([
      {
        type: "markdown",
        text: "- [ ] known\n\n  child readable",
      },
    ]);
    expect(result.text).toBe("- [ ] known child readable");
  });

  it.each([
    [
      "value",
      {
        type: "futureBlock",
        get value(): never {
          throw new Error("value getter");
        },
        children: [{ type: "text", value: "safe child" }],
      },
      "safe child",
    ],
    [
      "children",
      {
        type: "futureBlock",
        value: "safe value",
        get children(): never {
          throw new Error("children getter");
        },
      },
      "safe value",
    ],
    [
      "unreadable children",
      {
        type: "futureBlock",
        get children(): never {
          throw new Error("children getter");
        },
      },
      "[futureBlock]",
    ],
  ])(
    "keeps future nodes with throwing %s accessors local and readable",
    async (_name, node, text) => {
      const converter = createConverter({ parser: new FutureTaskNodeParser(node) });

      const result = await converter.convert("ignored");

      expect(result.blocks).toEqual([
        {
          type: "markdown",
          text:
            text === "[futureBlock]"
              ? "- [ ] known\n\n  \\[futureBlock\\]"
              : `- [ ] known\n\n  ${text}`,
        },
      ]);
      expect(result.text).toBe(`- [ ] known ${text}`);
      expect(result.degradations).not.toContainEqual(
        expect.objectContaining({ nodeType: "document", to: "section" }),
      );
    },
  );

  it("keeps future-node Slack syntax inert when markdown blocks are unavailable", async () => {
    const converter = createConverter({
      parser: new FutureTaskNodeParser({ type: "futureBlock", value: USER_ENTITY }),
    });

    const result = await converter.convert("ignored", {
      capabilities: "2025-02",
      capabilityOverrides: { markdownBlock: false },
    });
    const serializedBlocks = JSON.stringify(result.blocks);

    expect(serializedBlocks).toContain(USER_ENTITY);
    expect(serializedBlocks).not.toContain('"type":"user"');
    expect(result.text).toContain(USER_ENTITY);
  });

  it("projects adjacent labeled Slack links in tasks and normal rich text", async () => {
    const links = "<https://e.test|two words><https://f.test|three words>";
    const task = await convert(`- [ ] ${links}`);
    const paragraph = await convert(links);

    expect(task.text).toBe("- [ ] two wordsthree words");
    expect(richTextLinks(paragraph.blocks)).toEqual([
      { url: "https://e.test", text: "two words" },
      { url: "https://f.test", text: "three words" },
    ]);
  });

  it("accepts canonical mdast Slack links whose title is omitted", async () => {
    const converter = createConverter({ parser: new OmittedTitleSlackLinkParser() });

    const result = await converter.convert("ignored");

    expect(richTextLinks(result.blocks)).toEqual([{ url: "https://e.test", text: "two words" }]);
  });

  it("projects a 2,995-character Slack URL with a label in markdown strategy", async () => {
    const url = urlOfLength(2_995);
    const result = await createConverter({ strategy: "markdown-block" }).convert(
      `<${url}|readable label>`,
    );

    expect(result.text).toBe("readable label");
  });

  it.each([
    ["3,000-character URL", urlOfLength(3_000), "label", "label"],
    ["3,001-character URL", urlOfLength(3_001), "label", undefined],
    ["300-character label", LINK_URL, "l".repeat(300), "l".repeat(300)],
    ["301-character label", LINK_URL, "l".repeat(301), undefined],
  ])("enforces labeled-link component boundary: %s", async (_name, url, label, expected) => {
    const source = `<${url}|${label}>`;
    const result = await createConverter({ strategy: "markdown-block" }).convert(source);

    expect(result.text).toBe(expected ?? source);
  });

  it("projects long standard Markdown labels in one bounded pass", () => {
    const label = "label ".repeat(100).trim();

    expect(RENDERER.render(`[${label}](${LINK_URL})`)).toBe(label);
    expect(RENDERER.render(`[${label}](${LINK_URL}`)).toContain(LINK_URL);
  });

  it("does not repair labeled links across formatting boundaries", async () => {
    const source = "<https://e.test|two **words**>";
    const paragraph = await convert(source);
    const task = await convert(`- [ ] ${source}`);
    const markdown = await createConverter({ strategy: "markdown-block" }).convert(source);

    expect(richTextLinks(paragraph.blocks)).toEqual([]);
    expect(task.text).toContain("https://e.test|two words");
    expect(markdown.text).toContain("https://e.test|two words");
  });

  it.each([
    ["CRLF", "\r\n"],
    ["tab", "\t"],
    ["leading label whitespace", " "],
    ["trailing label whitespace", "word "],
  ])("keeps %s-spanning or malformed labeled links literal", async (_name, whitespace) => {
    const label =
      whitespace === " "
        ? `${whitespace}two words`
        : whitespace === "word "
          ? whitespace
          : `two${whitespace}words`;
    const source = `<https://e.test|${label}>`;
    const task = await convert(`- [ ] ${source}`);
    const markdown = await createConverter({ strategy: "markdown-block" }).convert(source);

    expect(task.text).toContain("https://e.test|");
    expect(markdown.text).toContain("https://e.test|");
  });

  it("does not activate a Slack entity assembled across formatting boundaries", async () => {
    const source = "- [ ] <@**U012AB3CD**>";
    const result = await convert(source);

    expect(result.blocks).toEqual([{ type: "markdown", text: source }]);
    expect(result.text).toBe("- [ ] <@U012AB3CD>");
  });

  it("preserves a complete entity inside formatting and keeps code literal", async () => {
    const source = `- [ ] **${USER_ENTITY}** and \`${USER_ENTITY}\``;
    const result = await convert(source);

    expect(result.blocks).toEqual([{ type: "markdown", text: source }]);
    expect(result.text).toBe(`- [ ] @U012AB3CD and ${USER_ENTITY}`);
  });

  it("keeps formatting-boundary entities literal in source projection fallbacks", async () => {
    const source = "- [ ] <@**U012AB3CD**>";
    const markdownStrategy = await createConverter({ strategy: "markdown-block" }).convert(source);
    const parserFallbackSource = parserSafetyFallbackSource(source, "\r\n");
    const parserFallback = await convert(parserFallbackSource);

    expect(RENDERER.render(source)).toBe("- [ ] <@U012AB3CD>");
    expect(markdownStrategy.blocks).toEqual([{ type: "markdown", text: source }]);
    expect(markdownStrategy.text).toBe("- [ ] <@U012AB3CD>");
    expect(parserFallback.blocks).toEqual([{ type: "markdown", text: parserFallbackSource }]);
    expect(parserFallback.text).toContain("- [ ] <@U012AB3CD>");
    expect(parserFallback.text).not.toContain("- [ ] @U012AB3CD");
  });

  it.each(IMAGE_ESCAPE_CASES)(
    "projects image opener escape parity in the public renderer: %s",
    (source, expected) => {
      expect(RENDERER.render(source)).toBe(expected);
    },
  );

  it.each(IMAGE_ESCAPE_CASES)(
    "projects image opener escape parity in markdown-block strategy: %s",
    async (content, expected) => {
      const source = `- [ ] ${content}`;
      const result = await createConverter({ strategy: "markdown-block" }).convert(source);

      expect(result.blocks).toEqual([{ type: "markdown", text: source }]);
      expect(result.text).toBe(`- [ ] ${expected}`);
    },
  );

  it.each(IMAGE_ESCAPE_CASES)(
    "projects image opener escape parity after parser-safety fallback: %s",
    async (content, expected) => {
      const prefix = `- [ ] ${content}`;
      const source = parserSafetyFallbackSource(prefix, "\r\n");
      const result = await convert(source);

      expect(result.blocks).toEqual([{ type: "markdown", text: source }]);
      expect(result.text.startsWith(`- [ ] ${expected} `)).toBe(true);
      expect(result.degradations).toContainEqual(
        expect.objectContaining({
          nodeType: "table",
          to: "markdown",
          details: expect.objectContaining({ code: "gfm_table_parse_budget_exceeded" }),
        }),
      );
    },
  );

  it.each([32, 33, 2_048, 2_049])(
    "handles CRLF before a run of %i backslashes without changing image parity",
    (backslashCount) => {
      const backslashes = "\\".repeat(backslashCount);
      const literalBackslashes = "\\".repeat(Math.floor(backslashCount / 2));
      const bang = backslashCount % 2 === 0 ? "" : "!";

      expect(RENDERER.render(`before\r\n${backslashes}![alt](${IMAGE_URL})`)).toBe(
        `before ${literalBackslashes}${bang}alt`,
      );
    },
  );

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

    expect(result.text).toBe(`- [ ] <span data-value="${brackets}">html</span> label`);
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

  it("observes an operation deadline immediately after synchronous parser work", async () => {
    let deadlineMs = Number.POSITIVE_INFINITY;
    const parser = new DeadlineExpiringParser(() => {
      deadlineMs = 0;
    });
    const renderer = new RecordingPlainTextRenderer();
    const converter = createConverter({ parser, plainText: renderer });

    await expect(
      converter.convertWithContext("- [ ] task", undefined, {
        signal: undefined,
        get deadlineMs() {
          return deadlineMs;
        },
      }),
    ).rejects.toMatchObject({
      name: "OperationDeadlineExceededError",
      stage: "parse",
    });
    expect(parser.calls).toBe(1);
    expect(renderer.renderCalls).toBe(0);
    expect(renderer.renderFromBlocksCalls).toBe(0);
  });

  it("checks operation expiry before rendering the parser-safety fallback", async () => {
    let deadlineMs = Number.POSITIVE_INFINITY;
    const parser = new DeadlineExpiringComplexityParser(() => {
      deadlineMs = 0;
    });
    const renderer = new RecordingPlainTextRenderer();
    const converter = createConverter({ parser, plainText: renderer });

    await expect(
      converter.convertWithContext("unsafe table", undefined, {
        signal: undefined,
        get deadlineMs() {
          return deadlineMs;
        },
      }),
    ).rejects.toMatchObject({
      name: "OperationDeadlineExceededError",
      stage: "parse",
    });
    expect(renderer.renderCalls).toBe(0);
    expect(renderer.renderFromBlocksCalls).toBe(0);
  });

  it("observes an operation deadline after the final adapter emits", async () => {
    let deadlineMs = Number.POSITIVE_INFINITY;
    const converter = createConverter({
      adapters: [
        new DeadlineExpiringAdapter(() => {
          deadlineMs = 0;
        }),
      ],
    });

    await expect(
      converter.convertWithContext("final adapter", undefined, {
        signal: undefined,
        get deadlineMs() {
          return deadlineMs;
        },
      }),
    ).rejects.toMatchObject({
      name: "OperationDeadlineExceededError",
      stage: "conversion",
    });
  });

  it.each([
    ["normal", undefined],
    ["split", { overflow: "split" as const }],
    ["markdown", { strategy: "markdown-block" as const }],
  ])("observes an operation deadline after %s notification rendering", async (_name, options) => {
    let deadlineMs = Number.POSITIVE_INFINITY;
    const renderer = new DeadlineExpiringPlainTextRenderer(() => {
      deadlineMs = 0;
    });
    const converter = createConverter({ plainText: renderer });
    const operation = {
      signal: undefined,
      get deadlineMs() {
        return deadlineMs;
      },
    };

    await expect(
      options !== undefined && "overflow" in options
        ? converter.convertToMessagesWithContext("- [ ] task", options, operation)
        : converter.convertWithContext("- [ ] task", options, operation),
    ).rejects.toMatchObject({
      name: "OperationDeadlineExceededError",
      stage: "notification",
    });
    expect(renderer.renderFromBlocksCalls).toBe(1);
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

class DeadlineExpiringParser implements MarkdownParser {
  calls = 0;
  private readonly expire: () => void;
  private readonly parser = new RemarkMarkdownParser();

  constructor(expire: () => void) {
    this.expire = expire;
  }

  parse(markdown: string, options: ParserOptions): Promise<Root> {
    this.calls += 1;
    this.expire();
    return this.parser.parse(markdown, options);
  }
}

class DeadlineExpiringComplexityParser implements MarkdownParser {
  private readonly expire: () => void;

  constructor(expire: () => void) {
    this.expire = expire;
  }

  parse(_markdown: string, _options: ParserOptions): Promise<Root> {
    this.expire();
    return Promise.reject(new GfmTableParseComplexityError("cells", 1, 10_001, 10_000));
  }
}

interface FutureNode {
  readonly type: string;
  readonly value?: string;
  readonly children?: FutureNode[];
}

class FutureTaskNodeParser implements MarkdownParser {
  private readonly futureNode: BlockContent;

  constructor(
    futureNode: FutureNode = {
      type: "futureBlock",
      value: "future readable",
    },
  ) {
    this.futureNode = futureNode as BlockContent;
  }

  parse(_markdown: string, _options: ParserOptions): Promise<Root> {
    return Promise.resolve({
      type: "root",
      children: [
        {
          type: "list",
          ordered: false,
          start: null,
          spread: true,
          children: [
            {
              type: "listItem",
              checked: false,
              spread: true,
              children: [
                {
                  type: "paragraph",
                  children: [{ type: "text", value: "known" }],
                },
                this.futureNode,
              ],
            },
          ],
        },
      ],
    });
  }
}

class OmittedTitleSlackLinkParser implements MarkdownParser {
  parse(_markdown: string, _options: ParserOptions): Promise<Root> {
    const urlAndFirstWord = "https://e.test|two";
    const linkStart = 1;
    const linkEnd = linkStart + urlAndFirstWord.length;
    return Promise.resolve({
      type: "root",
      children: [
        {
          type: "paragraph",
          children: [
            {
              type: "text",
              value: "<",
              position: position(0, linkStart),
            },
            {
              type: "link",
              url: urlAndFirstWord,
              children: [
                {
                  type: "text",
                  value: urlAndFirstWord,
                  position: position(linkStart, linkEnd),
                },
              ],
              position: position(linkStart, linkEnd),
            },
            {
              type: "text",
              value: " words>",
              position: position(linkEnd, linkEnd + 7),
            },
          ],
        },
      ],
    });
  }
}

function position(
  start: number,
  end: number,
): {
  readonly start: { readonly line: number; readonly column: number; readonly offset: number };
  readonly end: { readonly line: number; readonly column: number; readonly offset: number };
} {
  return {
    start: { line: 1, column: start + 1, offset: start },
    end: { line: 1, column: end + 1, offset: end },
  };
}

function urlOfLength(length: number): string {
  return "https://e.test/".padEnd(length, "a");
}

class DeadlineExpiringAdapter implements NodeAdapter {
  private readonly expire: () => void;

  constructor(expire: () => void) {
    this.expire = expire;
  }

  match(node: RootContent, _ctx: ConversionContext): boolean {
    return node.type === "paragraph";
  }

  plan(_node: RootContent, _ctx: ConversionContext): ReadonlyArray<Candidate> {
    return [
      {
        budget: { blocks: 1 },
        emit: (): ReadonlyArray<Block> => {
          this.expire();
          return [
            {
              type: "section",
              text: { type: "mrkdwn", text: "final adapter" },
            },
          ];
        },
      },
    ];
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

class DeadlineExpiringPlainTextRenderer implements PlainTextRenderer {
  renderFromBlocksCalls = 0;
  private readonly expire: () => void;

  constructor(expire: () => void) {
    this.expire = expire;
  }

  render(markdown: string): string {
    return markdown;
  }

  renderFromBlocks(_blocks: ReadonlyArray<Block>): string {
    this.renderFromBlocksCalls += 1;
    this.expire();
    return "custom block projection";
  }
}

function richTextLinks(
  blocks: ReadonlyArray<Block>,
): Array<{ readonly url: string; readonly text: string | undefined }> {
  const links: Array<{ readonly url: string; readonly text: string | undefined }> = [];
  for (const block of blocks) {
    if (block.type !== "rich_text") {
      continue;
    }
    for (const element of block.elements) {
      for (const inline of "elements" in element ? element.elements : []) {
        if (inline.type === "link") {
          links.push({ url: inline.url, text: inline.text });
        }
      }
    }
  }
  return links;
}

function parserSafetyFallbackSource(prefix: string, newline: "\n" | "\r\n"): string {
  const header = `| ${Array.from({ length: 257 }, () => "h").join(" | ")} |`;
  const delimiter = `| ${Array.from({ length: 257 }, () => "---").join(" | ")} |`;
  return [prefix, "", header, delimiter].join(newline);
}
