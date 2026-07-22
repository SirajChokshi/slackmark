import { describe, expect, it } from "vitest";

import { convert } from "../../src/index.js";
import { validateBlocks } from "../../src/validate/validate-blocks.js";

async function firstSectionElements(md: string) {
  const result = await convert(md);
  validateBlocks(result.blocks);
  const rich = result.blocks.find((b) => b.type === "rich_text");
  if (rich?.type !== "rich_text") throw new Error("expected rich_text");
  const section = rich.elements[0];
  if (section?.type !== "rich_text_section") throw new Error("expected section");
  return section.elements;
}

function textOf(elements: ReadonlyArray<{ type: string }>): string {
  return elements
    .filter((e): e is { type: "text"; text: string } => e.type === "text")
    .map((e) => e.text)
    .join("");
}

describe("liberal emoji shortcode conversion", () => {
  it("converts any well-formed shortcode, not just a curated set", async () => {
    const elements = await firstSectionElements("look :octopus: and :shrug: here");
    expect(elements).toContainEqual({ type: "emoji", name: "octopus" });
    expect(elements).toContainEqual({ type: "emoji", name: "shrug" });
  });

  it("converts custom workspace emoji names", async () => {
    const elements = await firstSectionElements("ship it :party-parrot: :blob_wave:");
    expect(elements).toContainEqual({ type: "emoji", name: "party-parrot" });
    expect(elements).toContainEqual({ type: "emoji", name: "blob_wave" });
  });

  it("still converts the legacy curated names", async () => {
    const elements = await firstSectionElements("done :white_check_mark: :tada: :+1: :100:");
    expect(elements).toContainEqual({ type: "emoji", name: "white_check_mark" });
    expect(elements).toContainEqual({ type: "emoji", name: "tada" });
    expect(elements).toContainEqual({ type: "emoji", name: "+1" });
    expect(elements).toContainEqual({ type: "emoji", name: "100" });
  });

  it("does not misparse clock times and ratios", async () => {
    const elements = await firstSectionElements("meet at 12:30 or 12:30:45 ratio 3:2:1");
    expect(elements.some((e) => e.type === "emoji")).toBe(false);
    expect(textOf(elements)).toBe("meet at 12:30 or 12:30:45 ratio 3:2:1");
  });

  it("does not match colon-separated words or empty names", async () => {
    const elements = await firstSectionElements("key: value: and a:b:c and :: end");
    expect(elements.some((e) => e.type === "emoji")).toBe(false);
  });

  it("requires boundaries on both sides", async () => {
    const noLeft = await firstSectionElements("x:tada: nope");
    expect(noLeft.some((e) => e.type === "emoji")).toBe(false);
    const noRight = await firstSectionElements(":tada:x nope");
    expect(noRight.some((e) => e.type === "emoji")).toBe(false);
  });

  it("converts adjacent shortcodes like Slack does", async () => {
    const elements = await firstSectionElements("go :tada::rocket:");
    expect(elements).toContainEqual({ type: "emoji", name: "tada" });
    expect(elements).toContainEqual({ type: "emoji", name: "rocket" });
  });

  it("converts inside styled phrasing without disturbing text styles", async () => {
    const elements = await firstSectionElements("**win :tada: now**");
    expect(elements).toContainEqual({ type: "emoji", name: "tada" });
    expect(elements.some((e) => e.type === "text" && e.style?.bold === true)).toBe(true);
  });

  it("leaves shortcodes inside inline code untouched", async () => {
    const elements = await firstSectionElements("use `:tada:` syntax");
    expect(elements.some((e) => e.type === "emoji")).toBe(false);
    expect(
      elements.some((e) => e.type === "text" && e.text === ":tada:" && e.style?.code === true),
    ).toBe(true);
  });
});
