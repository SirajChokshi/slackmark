import { describe, expect, it } from "vitest";

import { convert } from "../src/index.js";
import { validateBlocks } from "../src/validate/validate-blocks.js";

function contextNotes(blocks: Awaited<ReturnType<typeof convert>>["blocks"]): string[] {
  const notes: string[] = [];
  for (const block of blocks) {
    if (block.type !== "context") continue;
    for (const el of block.elements) {
      if (el.type === "mrkdwn") notes.push(el.text);
    }
  }
  return notes;
}

// GitHub renders footnotes referenced from other footnote bodies: the nested
// reference gets a marker and its definition joins the footnote list.

describe("footnote references inside footnote definitions", () => {
  it("uses resolved footnote numbers in task notification text", async () => {
    const result = await convert("- [ ] task[^alpha]\n\n[^alpha]: note");

    expect(result.text).toContain("- [ ] task[1]");
    expect(result.text).not.toContain("[^alpha]");
  });

  it("renders a footnote referenced only from another footnote body", async () => {
    const md = "top[^a]\n\n[^a]: body a with [^b]\n\n[^b]: body b";
    const result = await convert(md);
    validateBlocks(result.blocks);
    const notes = contextNotes(result.blocks);
    expect(notes.some((n) => n.includes("body a"))).toBe(true);
    expect(notes.some((n) => n.includes("body b"))).toBe(true);
    // The nested reference carries its marker in the body text.
    expect(notes.find((n) => n.includes("body a"))).toContain("[2]");
  });

  it("survives footnote cycles without dropping content", async () => {
    const md = "x[^a]\n\n[^a]: to b [^b]\n\n[^b]: back to a [^a]";
    const result = await convert(md);
    validateBlocks(result.blocks);
    const notes = contextNotes(result.blocks);
    expect(notes.some((n) => n.includes("to b"))).toBe(true);
    expect(notes.some((n) => n.includes("back to a"))).toBe(true);
    expect(notes.find((n) => n.includes("to b"))).toContain("[2]");
    expect(notes.find((n) => n.includes("back to a"))).toContain("[1]");
  });

  it("keeps self-reference markers in the body", async () => {
    const md = "x[^a]\n\n[^a]: sees itself [^a] here";
    const result = await convert(md);
    validateBlocks(result.blocks);
    const notes = contextNotes(result.blocks);
    expect(notes[0]).toContain("[1] sees itself [1] here");
  });

  it("still drops definitions never referenced from rendered content", async () => {
    const md = "top[^a]\n\n[^a]: body a\n\n[^b]: never referenced";
    const result = await convert(md);
    validateBlocks(result.blocks);
    const notes = contextNotes(result.blocks);
    expect(notes.some((n) => n.includes("body a"))).toBe(true);
    expect(notes.some((n) => n.includes("never referenced"))).toBe(false);
  });

  it("numbers deep chains in discovery order", async () => {
    const md = "start[^one]\n\n[^one]: first [^two]\n\n[^two]: second [^three]\n\n[^three]: third";
    const result = await convert(md);
    validateBlocks(result.blocks);
    const notes = contextNotes(result.blocks);
    expect(notes[0]).toContain("[1] first [2]");
    expect(notes[1]).toContain("[2] second [3]");
    expect(notes[2]).toContain("[3] third");
  });
});
