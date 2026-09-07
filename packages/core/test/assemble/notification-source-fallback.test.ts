import type { Root } from "mdast";

import { describe, expect, it } from "vitest";

import {
  DeterministicPlainTextRenderer,
  GfmTableParseComplexityError,
  createConverter,
  type MarkdownParser,
  type ParserOptions,
} from "../../src/index.js";
import { CountingParser } from "../support/notification-fakes.js";

const USER_ENTITY = "<@U012AB3CD>";

describe("notification source fallback", () => {
  it("keeps the emergency projector linear and pass-through oriented", () => {
    const renderer = new DeterministicPlainTextRenderer();
    const source = String.raw`# Heading
> quote *styled* \*literal\* [label](https://e.test) <@U012AB3CD>`;

    expect(renderer.render(source)).toBe(
      "Heading quote styled *literal* [label](https://e.test) <@U012AB3CD>",
    );
    expect(renderer.render("[".repeat(20_000))).toBe("[".repeat(20_000));
  });

  it("invokes the configured parser exactly once on normal conversion", async () => {
    const parser = new CountingParser();
    const converter = createConverter({ parser });

    const result = await converter.convert(String.raw`- [ ] \*literal\*`);

    expect(parser.calls).toBe(1);
    expect(result.text).toBe("- [ ] *literal*");
  });

  it("keeps explicit markdown-block strategy at zero parses", async () => {
    const parser = new CountingParser();
    const converter = createConverter({ parser, strategy: "markdown-block" });
    const source = String.raw`- [ ] \*literal\* ${USER_ENTITY}`;

    const result = await converter.convert(source);

    expect(parser.calls).toBe(0);
    expect(result.blocks).toEqual([{ type: "markdown", text: source }]);
    expect(result.text).toBe(`- [ ] *literal* <@U012AB3CD>`);
  });

  it("does not retry parsing after parser-safety refusal", async () => {
    const parser = new ComplexityParser();
    const converter = createConverter({ parser });
    const source = "| unsafe |";

    const result = await converter.convert(source);

    expect(parser.calls).toBe(1);
    expect(result.blocks).toEqual([{ type: "markdown", text: source }]);
    expect(result.text).toBe("| unsafe |");
    expect(result.degradations).toContainEqual(
      expect.objectContaining({
        nodeType: "table",
        to: "markdown",
        details: expect.objectContaining({ code: "gfm_table_parse_budget_exceeded" }),
      }),
    );
  });
});

class ComplexityParser implements MarkdownParser {
  calls: number;

  constructor() {
    this.calls = 0;
  }

  parse(_markdown: string, _options: ParserOptions): Promise<Root> {
    this.calls += 1;
    return Promise.reject(new GfmTableParseComplexityError("columns", 1, 257, 256));
  }
}
