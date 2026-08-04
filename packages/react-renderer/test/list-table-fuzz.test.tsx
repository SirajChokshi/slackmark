import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { BlockKit } from "../src/index.js";
import { mulberry32 } from "./mulberry32.js";

const SEEDS = Array.from({ length: 24 }, (_, index) => 0x4c495354 + index);
const ALIGNMENTS = [
  { expected: "", marker: "---" },
  { expected: "left", marker: ":---" },
  { expected: "center", marker: ":---:" },
  { expected: "right", marker: "---:" },
] as const;

function markdownFixture(seed: number): {
  readonly alignments: readonly string[];
  readonly checked: boolean;
  readonly source: string;
  readonly start: number;
  readonly taskName: string;
} {
  const random = mulberry32(seed);
  const start = 2 + Math.floor(random() * 12);
  const checked = random() >= 0.5;
  const taskTitle = `Task ${String(seed)}`;
  const taskName = `${taskTitle} Task detail ${String(seed)}`;
  const taskIndent = " ".repeat(String(start).length + 2);
  const looseIndent = " ".repeat(String(start + 1).length + 2);
  const alignments = Array.from({ length: 3 }, () => {
    return ALIGNMENTS[Math.floor(random() * ALIGNMENTS.length)] ?? ALIGNMENTS[0];
  });
  return {
    alignments: alignments.map((alignment) => alignment.expected),
    checked,
    source: [
      `${String(start)}. [${checked ? "x" : " "}] [${taskTitle}](https://example.test/tasks/${String(seed)})`,
      "",
      `${taskIndent}Task detail ${String(seed)}`,
      "",
      `${taskIndent}- Nested ${String(seed)}`,
      "",
      `${String(start + 1)}. Loose first ${String(seed)}`,
      "",
      `${looseIndent}Loose second ${String(seed)}`,
      "",
      "| a | b | c |",
      `| ${alignments.map((alignment) => alignment.marker).join(" | ")} |`,
      "| short |",
      "| one | two | three | discarded |",
    ].join("\n"),
    start,
    taskName,
  };
}

describe("seeded list, task, and table rendering", () => {
  it.each(SEEDS)("preserves Markdown DOM and accessibility invariants (seed %i)", (seed) => {
    const fixture = markdownFixture(seed);
    const view = render(<BlockKit data={[{ type: "markdown", text: fixture.source }]} />);
    const orderedList = view.container.querySelector("ol");
    const orderedItems = orderedList?.querySelectorAll(":scope > li");
    const checkbox = view.getByRole("checkbox", { name: fixture.taskName }) as HTMLInputElement;
    const taskLink = checkbox.closest("li")?.querySelector("a");
    const tableRows = view.container.querySelectorAll("tbody tr");

    expect(orderedList?.getAttribute("start"), `seed ${String(seed)} ordered start`).toBe(
      String(fixture.start),
    );
    expect(orderedItems).toHaveLength(2);
    expect(orderedItems?.[0]?.querySelector("ul > li")?.textContent).toBe(`Nested ${String(seed)}`);
    expect(orderedItems?.[1]?.querySelectorAll(":scope > div")).toHaveLength(2);
    expect(checkbox.checked).toBe(fixture.checked);
    expect(checkbox.disabled).toBe(true);
    checkbox.focus();
    expect(document.activeElement).not.toBe(checkbox);
    taskLink?.focus();
    expect(document.activeElement).toBe(taskLink);
    expect(tableRows).toHaveLength(2);
    expect(tableRows[0]?.querySelectorAll("td")).toHaveLength(3);
    expect(tableRows[1]?.querySelectorAll("td")).toHaveLength(3);
    expect([...view.container.querySelectorAll("th")].map((cell) => cell.style.textAlign)).toEqual(
      fixture.alignments,
    );
    expect(tableRows[1]?.textContent).not.toContain("discarded");

    view.unmount();
  });

  it.each(SEEDS)(
    "preserves rich-list semantics and degrades malformed shapes (seed %i)",
    (seed) => {
      const random = mulberry32(seed ^ 0x52494348);
      const offset = Math.floor(random() * 9) - 3;
      const indent = Math.floor(random() * 17) - 4;
      const expectedStart = Math.max(1, offset + 1);
      const expectedIndent = Math.min(8, Math.max(0, indent));
      const data: { readonly blocks: readonly unknown[] } = {
        blocks: [
          {
            type: "rich_text",
            elements: [
              {
                type: "rich_text_list",
                style: "ordered",
                offset,
                indent,
                elements: [
                  {
                    type: "rich_text_section",
                    elements: [{ type: "text", text: `Ordered ${String(seed)}` }],
                  },
                  {
                    type: "rich_text_section",
                    elements: [
                      {
                        type: "link",
                        text: `Link ${String(seed)}`,
                        url: `https://example.test/rich/${String(seed)}`,
                      },
                    ],
                  },
                ],
              },
              {
                type: "rich_text_list",
                style: "bullet",
                indent: indent + 1,
                elements: [
                  {
                    type: "rich_text_section",
                    elements: [{ type: "text", text: `Bullet ${String(seed)}` }],
                  },
                ],
              },
              {
                type: "rich_text_list",
                style: "ordered",
                elements: [{ type: "rich_text_section", elements: null }],
              },
            ],
          },
        ],
      };
      const view = render(<BlockKit data={data} />);
      const orderedList = view.container.querySelector("ol");
      const bulletList = view.container.querySelector("ul");

      expect(orderedList?.getAttribute("start")).toBe(String(expectedStart));
      expect(orderedList?.getAttribute("data-indent")).toBe(String(expectedIndent));
      expect(orderedList?.querySelectorAll(":scope > li")).toHaveLength(2);
      expect(orderedList?.querySelector("a")?.tabIndex).toBe(0);
      expect(bulletList?.querySelectorAll(":scope > li")).toHaveLength(1);
      expect(
        view.container.querySelector('[data-unhandled-rich-text-container="rich_text_list"]'),
      ).toBeTruthy();
      expect(view.container.textContent).not.toContain("[object Object]");

      view.unmount();
    },
  );
});
