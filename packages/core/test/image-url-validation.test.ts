import type { Root } from "mdast";
import { describe, expect, it } from "vitest";

import {
  createConverter,
  type ConvertOptions,
  type MarkdownParser,
  type ParserOptions,
} from "../src/index.js";
import { validateBlocks } from "../src/validate/validate-blocks.js";

const INVALID_IMAGE_URL = "https://e.test/a.png?x=|bad";

describe("image URL validation", () => {
  it.each([
    ["lone image", `![x](${INVALID_IMAGE_URL})`, undefined],
    ["inline image", `before ![x](${INVALID_IMAGE_URL}) after`, undefined],
    ["reference image", `before ![x][img] after\n\n[img]: ${INVALID_IMAGE_URL}`, undefined],
    ["list image", `- before ![x](${INVALID_IMAGE_URL}) after`, undefined],
    ["heading image", `# before ![x](${INVALID_IMAGE_URL}) after`, undefined],
    [
      "table image",
      `| image |\n| --- |\n| ![x](${INVALID_IMAGE_URL.replace("|", "\\|")}) |`,
      undefined,
    ],
    [
      "unicode task image",
      `- [ ] before ![x](${INVALID_IMAGE_URL}) after`,
      { capabilities: "conservative" } as const,
    ],
  ])("keeps an invalid URL inert on the %s path", async (_name, markdown, options) => {
    const result = await createConverter().convert(markdown, options as ConvertOptions | undefined);
    const serialized = JSON.stringify(result.blocks);

    validateBlocks(result.blocks);
    expect(serialized).not.toContain(`"url":${JSON.stringify(INVALID_IMAGE_URL)}`);
    expect(serialized).not.toContain(`"image_url":${JSON.stringify(INVALID_IMAGE_URL)}`);
    expect(serialized).toContain("x");
    expect(result.degradations).toContainEqual(
      expect.objectContaining({
        nodeType: "image",
        from: INVALID_IMAGE_URL,
        to: "text",
        details: expect.objectContaining({
          code: "invalid_image_url",
          stage: "validation",
        }),
      }),
    );
  });

  it.each(["|", "<", ">", "\u0001", "\u007f", "\n"])(
    "rejects the Slack URL delimiter/control %j before block emission",
    async (character) => {
      const url = `https://e.test/a.png?x=${character}bad`;
      const result = await createConverter({
        parser: new StaticParser(imageRoot(url)),
      }).convert("custom image");
      const serialized = JSON.stringify(result.blocks);

      validateBlocks(result.blocks);
      expect(serialized).not.toContain(`"url":${JSON.stringify(url)}`);
      expect(serialized).not.toContain(`"image_url":${JSON.stringify(url)}`);
      expect(result.degradations).toContainEqual(
        expect.objectContaining({
          nodeType: "image",
          from: url,
          to: "text",
          details: expect.objectContaining({ code: "invalid_image_url" }),
        }),
      );
    },
  );

  it("accepts a public image URL at Slack's exact 3,000-character boundary", async () => {
    const prefix = "https://e.test/";
    const suffix = ".png";
    const url = `${prefix}${"a".repeat(3_000 - prefix.length - suffix.length)}${suffix}`;
    const result = await createConverter({
      parser: new StaticParser(imageRoot(url)),
    }).convert("custom image");

    expect(url).toHaveLength(3_000);
    validateBlocks(result.blocks);
    expect(result.blocks).toContainEqual(
      expect.objectContaining({ type: "image", image_url: url }),
    );
    expect(result.degradations).toEqual([]);
  });
});

function imageRoot(url: string): Root {
  return {
    type: "root",
    children: [
      {
        type: "paragraph",
        children: [{ type: "image", url, alt: "x", title: null }],
      },
    ],
  };
}

class StaticParser implements MarkdownParser {
  private readonly root: Root;

  constructor(root: Root) {
    this.root = root;
  }

  parse(_markdown: string, _options: ParserOptions): Promise<Root> {
    return Promise.resolve(this.root);
  }
}
