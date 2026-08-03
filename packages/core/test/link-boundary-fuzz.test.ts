import type { Root } from "mdast";
import { describe, expect, it } from "vitest";

import {
  convert,
  createConverter,
  type Block,
  type ConversionResult,
  type MarkdownParser,
  type ParserOptions,
  type SlackMarkConverter,
} from "../src/index.js";
import { validateBlocks } from "../src/validate/validate-blocks.js";

const HTTP_PREFIX = "https://e.test/";
const LABELED_LINK_URL = "https://e.test/a%7Cb";

const MALFORMED_ABSOLUTE_URLS: ReadonlyArray<string> = [
  "https:",
  "https://",
  "https:///path",
  "http:relative",
  "mailto:",
];

const UNSAFE_URL_CHARACTERS: ReadonlyArray<readonly [string, string]> = [
  ...Array.from({ length: 32 }, (_, code): readonly [string, string] => [
    String.fromCodePoint(code),
    `%${code.toString(16).toUpperCase().padStart(2, "0")}`,
  ]),
  ["\u007f", "%7F"],
  ["|", "%7C"],
  ["<", "%3C"],
  [">", "%3E"],
  ["\u00a0", "%C2%A0"],
];

describe("generated URL boundary properties", () => {
  it("degrades malformed absolute links and images that validation rejects", async () => {
    const converter = createConverter({ parser: new GeneratedUrlParser() });

    for (const url of MALFORMED_ABSOLUTE_URLS) {
      const linkResult = await convertGenerated(converter, "link", url);
      validateBlocks(linkResult.blocks);
      expect(linkUrls(linkResult), url).toEqual([]);
      expect(linkResult.degradations, url).toContainEqual(
        expect.objectContaining({ nodeType: "link", to: "text" }),
      );
      expect(() => validateBlocks([linkBlock(url)]), url).toThrow(/invalid rich text link URL/u);

      const imageResult = await convertGenerated(converter, "image", url);
      validateBlocks(imageResult.blocks);
      expect(imageUrls(imageResult), url).toEqual([]);
      expect(linkUrls(imageResult), url).toEqual([]);
      expect(imageResult.degradations, url).toContainEqual(
        expect.objectContaining({
          nodeType: "image",
          from: url,
          to: "text",
          details: expect.objectContaining({ code: "invalid_image_url" }),
        }),
      );
      expect(() => validateBlocks([imageBlock(url)]), url).toThrow(/image_url invalid/u);
    }
  });

  it("rejects raw delimiters and controls while accepting their percent encoding", async () => {
    const converter = createConverter({ parser: new GeneratedUrlParser() });

    for (const [raw, encoded] of UNSAFE_URL_CHARACTERS) {
      const rawLinkUrl = `${HTTP_PREFIX}a${raw}b`;
      const rawLink = await convertGenerated(converter, "link", rawLinkUrl);
      validateBlocks(rawLink.blocks);
      expect(linkUrls(rawLink), printable(raw)).toEqual([]);
      expect(rawLink.degradations, printable(raw)).toContainEqual(
        expect.objectContaining({ nodeType: "link", to: "text" }),
      );
      expect(() => validateBlocks([linkBlock(rawLinkUrl)]), printable(raw)).toThrow(
        /invalid rich text link URL/u,
      );

      const encodedLinkUrl = `${HTTP_PREFIX}a${encoded}b`;
      const encodedLink = await convertGenerated(converter, "link", encodedLinkUrl);
      validateBlocks(encodedLink.blocks);
      expect(linkUrls(encodedLink), encoded).toEqual([encodedLinkUrl]);
      expect(encodedLink.degradations, encoded).toEqual([]);

      const rawImageUrl = `${HTTP_PREFIX}a${raw}b.png`;
      const rawImage = await convertGenerated(converter, "image", rawImageUrl);
      validateBlocks(rawImage.blocks);
      expect(imageUrls(rawImage), printable(raw)).toEqual([]);
      expect(linkUrls(rawImage), printable(raw)).toEqual([]);
      expect(rawImage.degradations, printable(raw)).toContainEqual(
        expect.objectContaining({
          nodeType: "image",
          to: "text",
          details: expect.objectContaining({ code: "invalid_image_url" }),
        }),
      );
      expect(() => validateBlocks([imageBlock(rawImageUrl)]), printable(raw)).toThrow(
        /image_url invalid/u,
      );

      const encodedImageUrl = `${HTTP_PREFIX}a${encoded}b.png`;
      const encodedImage = await convertGenerated(converter, "image", encodedImageUrl);
      validateBlocks(encodedImage.blocks);
      expect(imageUrls(encodedImage), encoded).toContain(encodedImageUrl);
      expect(encodedImage.degradations, encoded).toEqual([]);
    }
  });

  it.each([2_999, 3_000, 3_001])(
    "keeps conversion and validation aligned at %i URL characters",
    async (length) => {
      const converter = createConverter({ parser: new GeneratedUrlParser() });
      const linkUrl = HTTP_PREFIX.padEnd(length, "a");
      const imageUrl = `${HTTP_PREFIX}${"a".repeat(length - HTTP_PREFIX.length - 4)}.png`;
      const expectedValid = length <= 3_000;

      const linkResult = await convertGenerated(converter, "link", linkUrl);
      const imageResult = await convertGenerated(converter, "image", imageUrl);
      validateBlocks(linkResult.blocks);
      validateBlocks(imageResult.blocks);

      expect(linkUrls(linkResult)).toEqual(expectedValid ? [linkUrl] : []);
      expect(imageUrls(imageResult)).toEqual(expectedValid ? [imageUrl] : []);
      if (expectedValid) {
        expect(() => validateBlocks([linkBlock(linkUrl)])).not.toThrow();
        expect(() => validateBlocks([imageBlock(imageUrl)])).not.toThrow();
      } else {
        expect(() => validateBlocks([linkBlock(linkUrl)])).toThrow();
        expect(() => validateBlocks([imageBlock(imageUrl)])).toThrow();
      }
      expect(linkResult.degradations.length > 0).toBe(!expectedValid);
      expect(imageResult.degradations.length > 0).toBe(!expectedValid);
    },
  );
});

describe("Markdown and Slack link syntax properties", () => {
  it.each([
    [`[label](${LABELED_LINK_URL})`, "label"],
    [`<${LABELED_LINK_URL}>`, LABELED_LINK_URL],
    [`<${LABELED_LINK_URL}|label>`, "label"],
    [`&lt;${LABELED_LINK_URL}|two words&gt;`, "two words"],
    [`\\<${LABELED_LINK_URL}|two words\\>`, "two words"],
    [`<${LABELED_LINK_URL}|two \\*words\\*>`, "two *words*"],
  ])("preserves encoded delimiters through %s", async (markdown, label) => {
    const result = await convert(markdown);

    validateBlocks(result.blocks);
    expect(linkUrls(result)).toContain(LABELED_LINK_URL);
    expect(JSON.stringify(result.blocks)).toContain(JSON.stringify(label));
  });

  it("degrades a Markdown-escaped raw URL delimiter instead of emitting it", async () => {
    const result = await convert(String.raw`[label](https://e.test/a\|b)`);

    validateBlocks(result.blocks);
    expect(linkUrls(result)).toEqual([]);
    expect(result.degradations).toContainEqual(
      expect.objectContaining({ nodeType: "link", to: "text" }),
    );
  });

  it("keeps encoded image delimiters and degrades escaped raw delimiters", async () => {
    const encodedUrl = "https://e.test/a%7Cb.png";
    const encoded = await convert(`![alt](${encodedUrl})`);
    const escaped = await convert(String.raw`![alt](https://e.test/a\|b.png)`);

    validateBlocks(encoded.blocks);
    validateBlocks(escaped.blocks);
    expect(imageUrls(encoded)).toContain(encodedUrl);
    expect(imageUrls(escaped)).toEqual([]);
    expect(escaped.degradations).toContainEqual(
      expect.objectContaining({
        nodeType: "image",
        to: "text",
        details: expect.objectContaining({ code: "invalid_image_url" }),
      }),
    );
  });

  it.each([1, 300])("accepts a Slack labeled-link label at %i characters", async (length) => {
    const result = await convert(`<${LABELED_LINK_URL}|${"l".repeat(length)}>`);

    validateBlocks(result.blocks);
    expect(linkUrls(result)).toEqual([LABELED_LINK_URL]);
  });

  it.each([0, 301])("keeps an invalid %i-character Slack link label inert", async (length) => {
    const result = await convert(`<${LABELED_LINK_URL}|${"l".repeat(length)}>`);

    validateBlocks(result.blocks);
    expect(linkUrls(result)).toEqual([]);
  });

  it.each([1, 60])(
    "recognizes Slack user IDs at the %i-character suffix boundary",
    async (length) => {
      const userId = `U${"A".repeat(length)}`;
      const result = await convert(`<@${userId}>`);

      validateBlocks(result.blocks);
      expect(JSON.stringify(result.blocks)).toContain(`"user_id":"${userId}"`);
    },
  );

  it("keeps oversized and control-bearing Slack entity lookalikes inert", async () => {
    for (const userId of [`U${"A".repeat(61)}`, "UAA\u0000AA", "UAA\u007fAA"]) {
      const result = await convert(`<@${userId}>`);

      validateBlocks(result.blocks);
      expect(JSON.stringify(result.blocks), printable(userId)).not.toContain('"type":"user"');
    }
  });
});

function linkBlock(url: string): Block {
  return {
    type: "rich_text",
    elements: [
      {
        type: "rich_text_section",
        elements: [{ type: "link", url, text: "label" }],
      },
    ],
  };
}

function imageBlock(url: string): Block {
  return { type: "image", image_url: url, alt_text: "alt" };
}

function linkUrls(result: ConversionResult): string[] {
  const urls: string[] = [];
  for (const block of result.blocks) {
    if (block.type !== "rich_text") {
      continue;
    }
    for (const element of block.elements) {
      const inlines =
        element.type === "rich_text_list"
          ? element.elements.flatMap((section) => section.elements)
          : element.elements;
      for (const inline of inlines) {
        if (inline.type === "link") {
          urls.push(inline.url);
        }
      }
    }
  }
  return urls;
}

function imageUrls(result: ConversionResult): string[] {
  const urls: string[] = [];
  for (const block of result.blocks) {
    if (block.type === "image" && block.image_url !== undefined) {
      urls.push(block.image_url);
    }
  }
  return urls;
}

function printable(value: string): string {
  return JSON.stringify(value);
}

type GeneratedNodeKind = "link" | "image";

async function convertGenerated(
  converter: SlackMarkConverter,
  kind: GeneratedNodeKind,
  url: string,
): Promise<ConversionResult> {
  return converter.convert(`${kind}:${url}`);
}

class GeneratedUrlParser implements MarkdownParser {
  parse(markdown: string, _options: ParserOptions): Promise<Root> {
    const separator = markdown.indexOf(":");
    const kind = markdown.slice(0, separator);
    const url = markdown.slice(separator + 1);
    if (kind === "link") {
      return Promise.resolve(linkRoot(url));
    }
    if (kind === "image") {
      return Promise.resolve(imageRoot(url));
    }
    throw new Error(`Unknown generated node kind: ${kind}`);
  }
}

function linkRoot(url: string): Root {
  return {
    type: "root",
    children: [
      {
        type: "paragraph",
        children: [
          {
            type: "link",
            url,
            title: null,
            children: [{ type: "text", value: "label" }],
          },
        ],
      },
    ],
  };
}

function imageRoot(url: string): Root {
  return {
    type: "root",
    children: [
      {
        type: "paragraph",
        children: [{ type: "image", url, alt: "alt", title: null }],
      },
    ],
  };
}
