// @vitest-environment node

import type { Root, Text } from "mdast";
import { describe, expect, it } from "vitest";

import { parseMarkdown } from "../src/text/markdown-parser.js";
import {
  sourceForNode,
  sourceProtectionForText,
} from "../src/text/markdown-source-protection.js";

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
});
