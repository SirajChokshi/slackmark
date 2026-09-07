import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BlockKit } from "../src/index.js";

const table = {
  type: "data_table" as const,
  caption: "Team scores",
  page_size: 2,
  row_header_column_index: 0,
  rows: [
    [
      { type: "raw_text" as const, text: "Name" },
      { type: "raw_text" as const, text: "Score" },
    ],
    [
      { type: "raw_text" as const, text: "Ada" },
      { type: "raw_number" as const, value: 98, text: "98" },
    ],
    [
      { type: "raw_text" as const, text: "Grace" },
      { type: "raw_number" as const, value: 95, text: "95" },
    ],
    [
      { type: "raw_text" as const, text: "Linus" },
      { type: "raw_number" as const, value: 91, text: "91" },
    ],
  ],
};

function bodyNames(root: HTMLElement): string[] {
  return Array.from(root.querySelectorAll("tbody th[scope='row']"), (cell) => cell.textContent);
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("data_table interactions", () => {
  it("sorts a column from its header menu and marks the sorted header", () => {
    const { container } = render(<BlockKit data={{ blocks: [table] }} />);
    const score = screen.getByRole("button", { name: "Score" });
    expect(score.getAttribute("aria-haspopup")).toBe("menu");
    fireEvent.click(score);
    const menu = screen.getByRole("menu", { name: "Sort" });
    expect(menu.textContent).toContain("Sort");
    fireEvent.click(within(menu).getByRole("menuitem", { name: "Ascending" }));
    expect(screen.queryByRole("menu")).toBeNull();
    expect(bodyNames(container)).toEqual(["Linus", "Grace"]);
    expect(score.closest("th")?.getAttribute("aria-sort")).toBe("ascending");
    expect(score.querySelector("svg[data-icon='arrow-up']")).toBeTruthy();

    fireEvent.click(score);
    fireEvent.click(screen.getByRole("menuitem", { name: "Descending" }));
    expect(bodyNames(container)).toEqual(["Ada", "Grace"]);
    expect(score.querySelector("svg[data-icon='arrow-down']")).toBeTruthy();
  });

  it("filters from the header bar's field, highlights matches and keeps the band's height", () => {
    const { container } = render(<BlockKit data={{ blocks: [table] }} />);
    expect(container.querySelectorAll("tbody tr[aria-hidden='true']")).toHaveLength(0);
    fireEvent.click(screen.getByRole("button", { name: "Next page" }));
    expect(bodyNames(container)).toEqual(["Linus"]);
    expect(container.querySelectorAll("tbody tr[aria-hidden='true']")).toHaveLength(1);

    fireEvent.click(screen.getByRole("button", { name: "Search table" }));
    const field = screen.getByRole("textbox", { name: "Filter Team scores" });
    expect(screen.queryByRole("button", { name: "Search table" })).toBeNull();
    fireEvent.change(field, { target: { value: "gra" } });
    expect(bodyNames(container)).toEqual(["Grace"]);
    expect(container.querySelector("mark")?.textContent).toBe("Gra");
    expect(screen.getByRole("button", { name: "Next page" }).closest("div")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Clear" }));
    expect((field as HTMLInputElement).value).toBe("");
    expect(bodyNames(container)).toEqual(["Ada", "Grace"]);
    fireEvent.keyDown(field, { key: "Escape" });
    expect(screen.getByRole("button", { name: "Search table" })).toBeTruthy();
  });

  it("offers Copy table and Download table under More actions", async () => {
    const writeText = vi.fn<(text: string) => Promise<void>>(() => Promise.resolve());
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
    render(<BlockKit data={{ blocks: [table] }} />);
    fireEvent.click(screen.getByRole("button", { name: "More actions" }));
    const menu = screen.getByRole("menu", { name: "More actions" });
    expect(
      within(menu)
        .getAllByRole("menuitem")
        .map((item) => item.textContent),
    ).toEqual(["Copy table", "Download table"]);
    fireEvent.click(within(menu).getByRole("menuitem", { name: "Copy table" }));
    expect(writeText).toHaveBeenCalledWith("Name\tScore\nAda\t98\nGrace\t95\nLinus\t91");
    expect(screen.queryByRole("menu")).toBeNull();
    await Promise.resolve();
  });

  it("copies the visible text of rich_text cells rather than payload JSON", async () => {
    const writeText = vi.fn<(text: string) => Promise<void>>(() => Promise.resolve());
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
    render(
      <BlockKit
        data={{
          blocks: [
            {
              type: "data_table",
              caption: "Notes",
              rows: [
                [{ type: "raw_text", text: "Note" }],
                [
                  {
                    type: "rich_text",
                    elements: [
                      {
                        type: "rich_text_section",
                        elements: [
                          { type: "text", text: "Hello " },
                          { type: "text", text: "world" },
                        ],
                      },
                    ],
                  },
                ],
              ],
            },
          ],
        }}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "More actions" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Copy table" }));
    expect(writeText).toHaveBeenCalledWith("Note\nHello world");
    expect(writeText.mock.calls[0]?.[0]).not.toContain("rich_text_section");
    await Promise.resolve();
  });

  it("opens the full-screen view with every row, the filter and sorting", () => {
    render(<BlockKit data={{ blocks: [table] }} />);
    fireEvent.click(screen.getByRole("button", { name: "View Team scores" }));
    const dialog = screen.getByRole("dialog", { name: "Team scores" });
    expect(bodyNames(dialog)).toEqual(["Ada", "Grace", "Linus"]);
    expect(within(dialog).queryByRole("button", { name: "Next page" })).toBeNull();
    fireEvent.change(within(dialog).getByRole("textbox", { name: "Filter Team scores" }), {
      target: { value: "li" },
    });
    expect(bodyNames(dialog)).toEqual(["Linus"]);
    fireEvent.keyDown(dialog, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
