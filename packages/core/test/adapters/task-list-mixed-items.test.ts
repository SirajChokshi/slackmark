// A mixed list holds checked, unchecked and plain items. `checked` therefore has
// three states, and squeezing them into two rendered a plain bullet as unfinished
// work the author never wrote. Found by converting a mixed list; shipped in 0.6.1.
import { toString } from "mdast-util-to-string";
import { describe, expect, it } from "vitest";

import { convert } from "../../src/index.js";
import { emittedTaskList } from "../helpers/emitted-task-list.js";

// `- [x] ` with a trailing space is a plain item whose literal text is "[x]",
// not a task: GFM requires content after the checkbox.
const MIXED = "- [x] real task\n- [x] \n- plain item\n- [ ] unchecked";

describe("mixed task lists keep each item's own state", () => {
  it("does not turn a plain bullet into an unchecked task", async () => {
    const result = await convert(MIXED, { capabilities: "latest" });

    expect(result.blocks).toEqual([
      {
        type: "markdown",
        text: "- [x] real task\n- \\[x\\]\n- plain item\n- [ ] unchecked",
      },
    ]);
  });

  it("keeps a literal [x] literal rather than re-parsing it as a checkbox", async () => {
    // Without the escape, `- [x]` in the output is checkbox syntax again, which
    // is the same meaning change in a different place. The degenerate item only
    // reaches this serializer alongside a real task — on its own, no item has a
    // checked state, so the list is not a task list at all.
    const result = await convert("- [ ] real\n- [x] ", { capabilities: "latest" });

    expect(result.blocks).toEqual([{ type: "markdown", text: "- [ ] real\n- \\[x\\]" }]);
    // The reader should never see the backslash that held the bracket literal.
    expect(result.text).toBe("- [ ] real - [x]");
  });

  it("agrees with the rich_text rung about which items are tasks", async () => {
    const markdown = await convert(MIXED, { capabilities: "latest" });
    const richText = await convert(MIXED, { capabilities: "conservative" });

    // The markdown rung marks a task with `[x]`/`[ ]`; the rich_text rung marks
    // it with a ☑/☐ prefix. Both must mark the same two items.
    const markdownTasks = (markdown.blocks[0] as { text: string }).text
      .split("\n")
      .map((line) => /^- \[[ x]\]/.test(line));
    const sections = (
      richText.blocks[0] as {
        elements: ReadonlyArray<{
          elements: ReadonlyArray<{ elements: ReadonlyArray<{ text?: string }> }>;
        }>;
      }
    ).elements[0]?.elements;
    const richTextTasks = (sections ?? []).map((section) => {
      const first = section.elements[0]?.text ?? "";
      return first === "☑ " || first === "☐ ";
    });

    expect(markdownTasks).toEqual([true, false, false, true]);
    expect(richTextTasks).toEqual(markdownTasks);
  });

  it("keeps plain numbered items on both rungs without escaping inline code", async () => {
    const source = "- [ ] 968. Done\n- 1064. Pending";
    const latest = await convert(source, { capabilities: "latest" });
    const conservative = await convert(source, { capabilities: "conservative" });
    const codeTask = await convert("- [ ] Check `a\n  2. b`", { capabilities: "latest" });

    expect(latest.blocks).toEqual([
      { type: "markdown", text: "- [ ] 968. Done\n- 1064\\. Pending" },
    ]);
    const secondChild = (await emittedTaskList(source)).children[1]?.children[0];
    expect(secondChild?.type).toBe("paragraph");
    expect(secondChild !== undefined ? toString(secondChild) : "").toBe("1064. Pending");
    expect(conservative.text).toBe("• ☐ 968. Done\n• 1064. Pending");
    expect(codeTask.blocks).toEqual([{ type: "markdown", text: "- [ ] Check `a\n2. b`" }]);
  });
});
