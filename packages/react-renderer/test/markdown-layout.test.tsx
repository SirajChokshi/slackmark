import * as stylex from "@stylexjs/stylex";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { BlockKit } from "../src/index.js";
import { styles } from "../src/styles.js";

const SPACER_CLASS = stylex.props(styles.mdSpacerAfter).className ?? "";

function renderMarkdown(text: string): HTMLElement {
  const { container } = render(<BlockKit data={[{ type: "markdown", text }]} />);
  const block = container.querySelector('[data-block-type="markdown"]');
  if (!(block instanceof HTMLElement)) {
    throw new Error("Expected a markdown block");
  }
  return block;
}

function hasClassTokens(element: Element, className: string): boolean {
  const tokens = className.split(/\s+/).filter((token) => token !== "");
  if (tokens.length === 0) {
    return false;
  }
  const classNameValue = element.getAttribute("class") ?? "";
  const actual = new Set(classNameValue.split(/\s+/));
  return tokens.every((token) => actual.has(token));
}

function spacerCount(root: ParentNode): number {
  const elements = [root, ...root.querySelectorAll("*")].filter(
    (node): node is Element => node instanceof Element,
  );
  return elements.filter((element) => hasClassTokens(element, SPACER_CLASS)).length;
}

describe("markdown layout", () => {
  it("does not add the 8px rich spacer after a last visible node followed by definitions", () => {
    const trailingDefinition = ["See the [docs][ref].", "", "[ref]: https://example.com/docs"].join(
      "\n",
    );
    const trailingListDefinition = ["- item", "", "[ref]: https://example.com"].join("\n");
    const trailingQuoteDefinition = ["> quoted", "", "[ref]: https://example.com"].join("\n");
    const trailingFenceDefinition = ["```", "code", "```", "", "[ref]: https://example.com"].join(
      "\n",
    );

    expect(spacerCount(renderMarkdown("See the [docs][ref]."))).toBe(0);
    expect(spacerCount(renderMarkdown(trailingDefinition))).toBe(0);
    expect(spacerCount(renderMarkdown("- item"))).toBe(0);
    expect(spacerCount(renderMarkdown(trailingListDefinition))).toBe(0);
    expect(spacerCount(renderMarkdown("> quoted"))).toBe(0);
    expect(spacerCount(renderMarkdown(trailingQuoteDefinition))).toBe(0);
    expect(spacerCount(renderMarkdown("```\ncode\n```"))).toBe(0);
    expect(spacerCount(renderMarkdown(trailingFenceDefinition))).toBe(0);
  });

  it("keeps the 8px rich spacer when a visible successor follows a definition", () => {
    expect(
      spacerCount(
        renderMarkdown(
          [
            "See the [docs][ref].",
            "",
            "[ref]: https://example.com/docs",
            "",
            "Next paragraph.",
          ].join("\n"),
        ),
      ),
    ).toBe(1);
    expect(spacerCount(renderMarkdown("See the [docs][ref].\n\nNext paragraph."))).toBe(1);
  });

  it("zeroes the frame padding when markdown lays out flush and keeps the companion end margin", () => {
    const { container } = render(
      <BlockKit
        data={[
          { type: "markdown", text: "Leading paragraph." },
          { type: "section", text: { type: "plain_text", text: "After" } },
        ]}
      />,
    );
    const markdown = container.querySelector('[data-block-type="markdown"]');
    const section = container.querySelector('[data-block-type="section"]');
    const flushClass = stylex.props(styles.blockFlush).className ?? "";
    const flushKeys = Object.keys(styles.blockFlush as object);
    const blockEntries = Object.entries(styles.block as Record<string, string>);
    const blockMarginClass =
      blockEntries.find(([key]) => key.startsWith("marginBottom-"))?.[1] ?? "";

    expect(markdown).toBeInstanceOf(HTMLElement);
    expect(section).toBeInstanceOf(HTMLElement);
    expect(flushClass).not.toBe("");
    expect(blockMarginClass).not.toBe("");
    expect(markdown instanceof HTMLElement && hasClassTokens(markdown, flushClass)).toBe(true);
    expect(section instanceof HTMLElement && hasClassTokens(section, flushClass)).toBe(false);
    expect(markdown instanceof HTMLElement && hasClassTokens(markdown, blockMarginClass)).toBe(
      true,
    );
    expect(flushKeys.some((key) => key.startsWith("paddingBlock-"))).toBe(true);
    expect(flushKeys.some((key) => key.startsWith("marginBottom-"))).toBe(false);
    expect(screen.getByText("Leading paragraph.")).toBeTruthy();
    expect(screen.getByText("After")).toBeTruthy();
  });
});
