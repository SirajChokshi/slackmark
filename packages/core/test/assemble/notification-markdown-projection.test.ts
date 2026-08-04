import type { Root } from "mdast";
import { describe, expect, it } from "vitest";

import {
  convert,
  createConverter,
  type MarkdownParser,
  type ParserOptions,
} from "../../src/index.js";
import { validateBlocks } from "../../src/validate/validate-blocks.js";
import {
  FutureTaskNodeParser,
  OmittedTitleSlackLinkParser,
  PositionlessPipeLinkParser,
  RecordingPlainTextRenderer,
  richTextLinks,
} from "../support/notification-fakes.js";

const USER_ENTITY = "<@U012AB3CD>";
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

  it.each([
    [String.raw`\![alt](https://e.test/image.png)`, "!alt"],
    [String.raw`\\![alt](https://e.test/image.png)`, String.raw`\alt`],
    [String.raw`\\\![alt](https://e.test/image.png)`, String.raw`\!alt`],
  ])("projects task image escape parity from canonical nodes: %s", async (content, expected) => {
    const source = `- [ ] ${content}`;
    const result = await convert(source);

    expect(result.blocks).toEqual([{ type: "markdown", text: source }]);
    expect(result.text).toBe(`- [ ] ${expected}`);
  });

  it("keeps unknown task-item nodes readable without replacing successful blocks", async () => {
    const result = await createConverter({ parser: new FutureTaskNodeParser() }).convert("ignored");

    expect(result.blocks).toEqual([
      {
        type: "markdown",
        text: "- [ ] known\n\n  future readable",
      },
    ]);
    expect(result.text).toBe("- [ ] known future readable");
    expect(result.degradations).toContainEqual({
      nodeType: "listItem",
      from: "futureBlock",
      to: "text",
      reason: "Unsupported task item block flattened into markdown text",
      path: "root[0]",
    });
  });

  it("reuses bounded root discovery instead of invoking a custom iterator", async () => {
    const fixture = instrumentedRoot(false);
    const result = await createConverter({
      parser: new StaticRootParser(fixture.root),
    }).convert("source fallback");

    expect(result.text).toBe("snapshot child");
    expect(result.degradations).not.toContainEqual(
      expect.objectContaining({ nodeType: "document" }),
    );
    expect(fixture.reads).toEqual({ indexed: 1, iterator: 0, length: 1 });
  });

  it("uses source fallback when bounded discovery cannot read a root child", async () => {
    const fixture = instrumentedRoot(true);
    const result = await createConverter({
      parser: new StaticRootParser(fixture.root),
    }).convert("source fallback");

    expect(result.blocks).toEqual([{ type: "markdown", text: "source fallback" }]);
    expect(result.text).toBe("source fallback");
    expect(result.degradations).toContainEqual(
      expect.objectContaining({
        nodeType: "document",
        from: "parsed AST",
        to: "markdown",
        details: expect.objectContaining({
          code: "semantic_ast_malformed",
          stage: "discovery",
        }),
      }),
    );
    expect(fixture.reads).toEqual({ indexed: 1, iterator: 0, length: 1 });
  });

  it("uses path-local cycle detection so DAG aliases render at each occurrence", async () => {
    const shared = { type: "text", value: "shared" };
    const result = await createConverter({
      parser: new FutureTaskNodeParser({
        type: "futureBlock",
        children: [shared, shared],
      }),
    }).convert("ignored");

    expect(result.blocks).toEqual([
      {
        type: "markdown",
        text: "- [ ] known\n\n  shared shared",
      },
    ]);
    expect(result.text).toBe("- [ ] known shared shared");
  });

  it("keeps cycles local while retaining readable siblings", async () => {
    const cyclic: { type: string; children: unknown[] } = {
      type: "futureBlock",
      children: [],
    };
    cyclic.children.push({ type: "text", value: "cycle" }, cyclic, {
      type: "text",
      value: "safe",
    });

    const result = await createConverter({
      parser: new FutureTaskNodeParser(cyclic),
    }).convert("ignored");

    expect(result.blocks).toEqual([
      {
        type: "markdown",
        text: "- [ ] known\n\n  cycle safe",
      },
    ]);
    expect(result.text).toBe("- [ ] known cycle safe");
  });

  it("uses source fallback when a future-node tree exceeds semantic depth", async () => {
    let future: unknown = { type: "text", value: "unreachable" };
    for (let depth = 0; depth < 20_000; depth += 1) {
      future = { type: "futureBlock", children: [future] };
    }
    const result = await createConverter({
      parser: new FutureTaskNodeParser(future),
    }).convert("ignored");

    expect(result.blocks).toEqual([{ type: "markdown", text: "ignored" }]);
    expect(result.text).toBe("ignored");
    expect(result.degradations).toContainEqual(
      expect.objectContaining({
        nodeType: "document",
        to: "markdown",
        details: expect.objectContaining({ code: "semantic_ast_budget_exceeded" }),
      }),
    );
  });

  it("uses source fallback when future-node breadth exceeds semantic work", async () => {
    const children = Array.from({ length: 5_000 }, () => ({ type: "text", value: "x" }));
    const result = await createConverter({
      parser: new FutureTaskNodeParser({ type: "futureBlock", children }),
    }).convert("ignored");
    expect(result.blocks).toEqual([{ type: "markdown", text: "ignored" }]);
    expect(result.text).toBe("ignored");
    expect(result.degradations).toContainEqual(
      expect.objectContaining({
        nodeType: "document",
        to: "markdown",
        details: expect.objectContaining({ code: "semantic_ast_budget_exceeded" }),
      }),
    );
  });

  it.each([
    [
      "throwing type",
      {
        get type(): never {
          throw new Error("type getter");
        },
        value: "future readable",
      },
      "future readable",
    ],
    [
      "throwing value",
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
      "throwing children",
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
  ])("keeps a future node with %s local and readable", async (_name, node, text) => {
    const result = await createConverter({
      parser: new FutureTaskNodeParser(node),
    }).convert("ignored");

    expect(result.text).toBe(`- [ ] known ${text}`);
    expect(result.degradations).not.toContainEqual(
      expect.objectContaining({ nodeType: "document", to: "section" }),
    );
  });

  it("keeps a revoked children proxy local", async () => {
    const revoked = Proxy.revocable([], {});
    revoked.revoke();
    const result = await createConverter({
      parser: new FutureTaskNodeParser({
        type: "futureBlock",
        children: revoked.proxy,
      }),
    }).convert("ignored");

    expect(result.blocks).toEqual([
      {
        type: "markdown",
        text: "- [ ] known\n\n  \\[futureBlock\\]",
      },
    ]);
    expect(result.text).toBe("- [ ] known [futureBlock]");
    expect(result.degradations).not.toContainEqual(
      expect.objectContaining({ nodeType: "document", to: "section" }),
    );
  });

  it("keeps future-node Slack syntax inert when markdown blocks are unavailable", async () => {
    const converter = createConverter({
      parser: new FutureTaskNodeParser({ type: "futureBlock", value: USER_ENTITY }),
    });

    const result = await converter.convert("ignored", {
      capabilities: "2025-02",
      capabilityOverrides: { markdownBlock: false },
    });

    expect(JSON.stringify(result.blocks)).toContain(USER_ENTITY);
    expect(JSON.stringify(result.blocks)).not.toContain('"type":"user"');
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
    const result = await createConverter({
      parser: new OmittedTitleSlackLinkParser(),
    }).convert("ignored");

    expect(richTextLinks(result.blocks)).toEqual([{ url: "https://e.test", text: "two words" }]);
  });

  it("degrades a positionless parser link containing a Slack-breaking pipe", async () => {
    const result = await createConverter({
      parser: new PositionlessPipeLinkParser(),
    }).convert("ignored");

    validateBlocks(result.blocks);
    expect(richTextLinks(result.blocks)).toEqual([]);
    expect(result.blocks).toEqual([
      {
        type: "rich_text",
        elements: [
          {
            type: "rich_text_section",
            elements: [
              {
                type: "text",
                text: "label (https://e.test|bad)",
                style: undefined,
              },
            ],
          },
        ],
      },
    ]);
    expect(result.degradations).toContainEqual(
      expect.objectContaining({
        nodeType: "link",
        from: "link",
        to: "text",
        reason: "Invalid or oversized URL",
      }),
    );
  });

  it.each([
    ["3,000-character URL", urlOfLength(3_000), "label", "label"],
    ["3,001-character URL", urlOfLength(3_001), "label", undefined],
    ["300-character label", LINK_URL, "l".repeat(300), "l".repeat(300)],
    ["301-character label", LINK_URL, "l".repeat(301), undefined],
    ["pipe in label", LINK_URL, "bad|label", undefined],
    ["control in label", LINK_URL, "bad\u0001label", undefined],
  ])("enforces labeled-link component boundary: %s", async (_name, url, label, expected) => {
    const source = `<${url}|${label}>`;
    const result = await createConverter({ strategy: "markdown-block" }).convert(source);

    expect(result.text).toBe(expected ?? source);
  });

  it("does not repair labeled links across formatting boundaries", async () => {
    const source = "<https://e.test|two **words**>";
    const paragraph = await convert(source);
    const task = await convert(`- [ ] ${source}`);

    expect(richTextLinks(paragraph.blocks)).toEqual([]);
    expect(task.text).toContain("https://e.test|two words");
  });

  it("uses decoded link labels and preserves inline-code boundaries", async () => {
    const source = "- [ ] [AT&amp;T](https://e.test) and `code\\\\`";
    const result = await convert(source);

    expect(result.text).toBe("- [ ] AT&T and code\\\\");
  });

  it("honors injected PlainTextRenderer DI for generated markdown blocks", async () => {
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

    const result = await createConverter().convertToMessages(source, {
      capabilities: "latest",
      overflow: "split",
    });

    expect(result.messages).toHaveLength(2);
    expect(result.messages.flatMap((message) => message.blocks)).toHaveLength(52);
    expect(result.messages.map((message) => message.text).join("\n")).not.toContain(String.raw`\*`);
    expect(result.messages.map((message) => message.text).join("\n")).toContain("*task 25*");
  });
});

function urlOfLength(length: number): string {
  return "https://e.test/".padEnd(length, "a");
}

interface RootArrayReads {
  indexed: number;
  iterator: number;
  length: number;
}

function instrumentedRoot(throwOnIndex: boolean): {
  readonly root: Root;
  readonly reads: RootArrayReads;
} {
  const reads: RootArrayReads = { indexed: 0, iterator: 0, length: 0 };
  const target: Root["children"] = [
    {
      type: "paragraph",
      children: [{ type: "text", value: "snapshot child" }],
    },
  ];
  const children = new Proxy(target, {
    get(value, property, receiver): unknown {
      if (property === Symbol.iterator) {
        reads.iterator += 1;
        throw new Error("custom root iterator must not run");
      }
      if (property === "length") {
        reads.length += 1;
      } else if (property === "0") {
        reads.indexed += 1;
        if (throwOnIndex) {
          throw new Error("root child is unreadable");
        }
      }
      return Reflect.get(value, property, receiver);
    },
  });
  return { root: { type: "root", children }, reads };
}

class StaticRootParser implements MarkdownParser {
  private readonly root: Root;

  constructor(root: Root) {
    this.root = root;
  }

  parse(_markdown: string, _options: ParserOptions): Promise<Root> {
    return Promise.resolve(this.root);
  }
}
