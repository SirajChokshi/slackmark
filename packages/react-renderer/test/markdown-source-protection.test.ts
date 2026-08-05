// @vitest-environment node

import type { Root, RootContent, Text } from "mdast";
import { describe, expect, it } from "vitest";

import { parseMarkdown } from "../src/text/markdown-parser.js";
import { sourceForNode, sourceProtectionForText } from "../src/text/markdown-source-protection.js";

function parse(source: string): Root {
  const root = parseMarkdown(source);
  if (root === undefined) {
    throw new Error("Expected accepted Markdown");
  }
  return root;
}

function paragraphText(root: Root): Text {
  const paragraph = root.children[0];
  if (paragraph?.type !== "paragraph") {
    throw new Error("Expected paragraph");
  }
  const text = paragraph.children[0];
  if (text?.type !== "text") {
    throw new Error("Expected text");
  }
  return text;
}

function protectedIndexes(node: Text, source: string): readonly number[] {
  const protection = sourceProtectionForText(node, source);
  const indexes: number[] = [];
  for (let index = 0; index < node.value.length; index += 1) {
    if (protection[index + 1] !== protection[index]) {
      indexes.push(index);
    }
  }
  return indexes;
}

function textWithValue(root: Root, value: string): Text {
  const pending: RootContent[] = [...root.children];
  while (pending.length > 0) {
    const node = pending.pop();
    if (node === undefined) {
      continue;
    }
    if (node.type === "text" && node.value === value) {
      return node;
    }
    if ("children" in node) {
      for (const child of node.children) {
        pending.push(child);
      }
    }
  }
  throw new Error(`Expected text node ${JSON.stringify(value)}`);
}

describe("Markdown source protection", () => {
  it.each([
    ["CRLF after an entity", "&lt;@ENC>\r\n<@LIVE>", "<@ENC>\r\n<@LIVE>"],
    ["CR after an escape", "\\<@ESC>\r<@LIVE>", "<@ESC>\r<@LIVE>"],
    ["LF after an entity", "&lt;@ENC>\n<@LIVE>", "<@ENC>\n<@LIVE>"],
  ])("keeps exact %s coordinates", (_name, source, value) => {
    const node = paragraphText(parse(source));

    expect(node.value).toBe(value);
    expect(sourceForNode(node, source)).toBe(source);
    expect(protectedIndexes(node, source)).toEqual([0]);
  });

  it.each([
    ["without a BOM", ""],
    ["with a leading BOM", "\uFEFF"],
  ])("uses canonical source coordinates %s", (_name, prefix) => {
    const source = `${prefix}&#91;open](https://example.test)`;
    const node = paragraphText(parse(source));

    expect(node.value).toBe("[open](");
    expect(sourceForNode(node, source)).toBe("&#91;open](");
    expect(protectedIndexes(node, source)).toEqual([0]);
  });

  it("maps entities, NUL, escapes, and Unicode in UTF-16 coordinates", () => {
    const source = "😀 &#x1F600; \u0000\\<@ESC> <@LIVE>";
    const node = paragraphText(parse(source));

    expect(node.value).toBe("😀 😀 �<@ESC> <@LIVE>");
    expect(sourceForNode(node, source)).toBe(source);
    expect(protectedIndexes(node, source)).toEqual([3, 4, 6, 7]);
  });

  it("slices and protects a nested strong text node across CRLF", () => {
    const source = "**&lt;@ENC>\r\n<@LIVE>**";
    const paragraph = parse(source).children[0];
    if (paragraph?.type !== "paragraph" || paragraph.children[0]?.type !== "strong") {
      throw new Error("Expected strong paragraph");
    }
    const strong = paragraph.children[0];
    const node = strong.children[0];
    if (node?.type !== "text") {
      throw new Error("Expected strong text");
    }

    expect(sourceForNode(strong, source)).toBe(source);
    expect(sourceForNode(node, source)).toBe("&lt;@ENC>\r\n<@LIVE>");
    expect(node.value).toBe("<@ENC>\r\n<@LIVE>");
    expect(protectedIndexes(node, source)).toEqual([0]);
  });

  it("slices and protects a linked text node across CR", () => {
    const source = "[\\<@ESC>\r<@LIVE>](https://example.com)";
    const paragraph = parse(source).children[0];
    if (paragraph?.type !== "paragraph" || paragraph.children[0]?.type !== "link") {
      throw new Error("Expected linked paragraph");
    }
    const link = paragraph.children[0];
    const node = link.children[0];
    if (node?.type !== "text") {
      throw new Error("Expected linked text");
    }

    expect(sourceForNode(link, source)).toBe(source);
    expect(sourceForNode(node, source)).toBe("\\<@ESC>\r<@LIVE>");
    expect(node.value).toBe("<@ESC>\r<@LIVE>");
    expect(protectedIndexes(node, source)).toEqual([0]);
  });

  it("preserves line endings and encoded syntax inside code", () => {
    const source = "`&lt;@CODE>\r\n<@CODE2>`";
    const paragraph = parse(source).children[0];
    if (paragraph?.type !== "paragraph" || paragraph.children[0]?.type !== "inlineCode") {
      throw new Error("Expected inline code");
    }
    const code = paragraph.children[0];

    expect(sourceForNode(code, source)).toBe(source);
    expect(code.value).toBe("&lt;@CODE>\r\n<@CODE2>");
  });

  it.each([
    [
      "a continued list item",
      "- before\n  <@LIST> &#91;open](https://example.test)",
      "before\n<@LIST> [open](",
    ],
    [
      "a blockquote",
      "> before\n> <@QUOTE> &#91;open](https://example.test)",
      "before\n<@QUOTE> [open](",
    ],
    [
      "a list nested in a blockquote",
      "> - before\n>   <@NESTED> &#91;open](https://example.test)",
      "before\n<@NESTED> [open](",
    ],
    [
      "a table cell",
      "| before | <@TABLE> &#91;open](https://example.test) |\n| --- | --- |",
      "<@TABLE> [open](",
    ],
    [
      "a list continuation after inline code",
      "- before `code`\n  <@CODE> &#91;open](https://example.test)",
      "\n<@CODE> [open](",
    ],
  ])("maps transformations inside %s without protecting literal text", (_name, source, value) => {
    const node = textWithValue(parse(source), value);

    expect(sourceForNode(node, source)).not.toBe(value);
    expect(protectedIndexes(node, source)).toEqual([value.lastIndexOf("[")]);
  });

  it("keeps the exact-source fallback when an omitted prefix was itself transformed", () => {
    const source = String.raw`\> <@LIVE>`;
    const node: Text = {
      type: "text",
      value: "<@LIVE>",
      position: {
        start: { line: 1, column: 1, offset: 0 },
        end: { line: 1, column: source.length + 1, offset: source.length },
      },
    };

    expect(protectedIndexes(node, source)).toEqual(
      Array.from({ length: node.value.length }, (_value, index) => index),
    );
  });

  it("leaves offset-free nodes independent of source coordinates", () => {
    const node: Text = { type: "text", value: "[open](" };
    const source = "\uFEFF&#91;open](";

    expect(sourceForNode(node, source)).toBeUndefined();
    expect(sourceProtectionForText(node, source)).toHaveLength(0);
  });
});
