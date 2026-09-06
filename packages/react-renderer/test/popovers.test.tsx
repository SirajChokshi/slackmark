import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { BlockKit, type BlockKitAction } from "../src/index.js";

function option(text: string, value: string) {
  return { text: { type: "plain_text" as const, text }, value };
}

describe("control popovers", () => {
  it("opens a select's list on the keyboard, filters as you type and picks with Enter", () => {
    const actions: BlockKitAction[] = [];
    render(
      <BlockKit
        data={{
          blocks: [
            {
              type: "actions",
              elements: [
                {
                  type: "static_select",
                  action_id: "pick",
                  placeholder: { type: "plain_text", text: "Pick one" },
                  options: [
                    option("Alpha", "alpha"),
                    option("Beta", "beta"),
                    option("Gamma", "gamma"),
                  ],
                },
              ],
            },
          ],
        }}
        onAction={(action) => {
          actions.push(action);
        }}
      />,
    );
    const combobox = screen.getByRole("combobox", { name: "Pick one" });
    expect(screen.queryByRole("listbox")).toBeNull();

    fireEvent.keyDown(combobox, { key: "ArrowDown" });
    expect(combobox.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getAllByRole("option")).toHaveLength(3);
    // The first row is active as soon as the list opens.
    expect(combobox.getAttribute("aria-activedescendant")).toBe(
      screen.getByRole("option", { name: "Alpha" }).id,
    );

    fireEvent.change(combobox, { target: { value: "ga" } });
    expect(screen.getAllByRole("option").map((entry) => entry.textContent)).toEqual(["Gamma"]);

    fireEvent.keyDown(combobox, { key: "Enter" });
    expect(actions).toEqual([{ actionId: "pick", type: "static_select", value: "gamma" }]);
    expect(combobox.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(combobox.parentElement?.querySelector("[data-select-value]")?.textContent).toBe("Gamma");
  });

  it("renders option groups, descriptions and the input block's Clear selection row", () => {
    const actions: BlockKitAction[] = [];
    render(
      <BlockKit
        data={{
          blocks: [
            {
              type: "input",
              label: { type: "plain_text", text: "Produce" },
              element: {
                type: "static_select",
                action_id: "produce",
                placeholder: { type: "plain_text", text: "Pick produce" },
                initial_option: {
                  text: { type: "plain_text", text: "Banana" },
                  value: "banana",
                },
                option_groups: [
                  {
                    label: { type: "plain_text", text: "Fruit" },
                    options: [
                      {
                        text: { type: "plain_text", text: "Apple" },
                        value: "apple",
                        description: { type: "plain_text", text: "Crisp and sweet" },
                      },
                      option("Banana", "banana"),
                    ],
                  },
                  {
                    label: { type: "plain_text", text: "Vegetables" },
                    options: [option("Carrot", "carrot")],
                  },
                ],
              },
            },
          ],
        }}
        onAction={(action) => {
          actions.push(action);
        }}
      />,
    );
    const combobox = screen.getByRole("combobox", { name: "Produce" });
    fireEvent.mouseDown(combobox.parentElement as HTMLElement);
    const list = screen.getByRole("listbox");
    // Group headers and the divider are presentational; the four options
    // (Clear selection + three produce) are the selectable rows.
    expect(list.querySelectorAll("[role='presentation']")).toHaveLength(3);
    const options = screen.getAllByRole("option");
    // Grouped lists use the tinted active row with the Enter keycap.
    expect(options.map((entry) => entry.textContent)).toEqual([
      "Clear selection",
      "AppleCrisp and sweetEnter",
      "Banana",
      "Carrot",
    ]);
    // The cursor opens on the first real option, not on Clear selection.
    expect(combobox.getAttribute("aria-activedescendant")).toBe(options[1]?.id);
    expect(options[2]?.getAttribute("aria-selected")).toBe("true");

    fireEvent.click(options[0] as HTMLElement);
    expect(actions.at(-1)).toEqual({ actionId: "produce", type: "static_select", value: "" });
    expect(combobox.parentElement?.querySelector("[data-select-value]")?.textContent).toBe(
      "Pick produce",
    );
    // Without a value there is nothing to clear.
    fireEvent.mouseDown(combobox.parentElement as HTMLElement);
    expect(screen.getAllByRole("option")[0]?.getAttribute("data-option-value")).toBe("apple");
  });

  it("closes the list on Escape without picking", () => {
    render(
      <BlockKit
        data={{
          blocks: [
            {
              type: "actions",
              elements: [
                {
                  type: "static_select",
                  action_id: "pick",
                  placeholder: { type: "plain_text", text: "Pick one" },
                  options: [option("Alpha", "alpha")],
                },
              ],
            },
          ],
        }}
      />,
    );
    const combobox = screen.getByRole("combobox", { name: "Pick one" });
    fireEvent.mouseDown(combobox.parentElement as HTMLElement);
    expect(screen.getByRole("listbox")).toBeTruthy();
    fireEvent.keyDown(combobox, { key: "Escape" });
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(combobox.parentElement?.querySelector("[data-select-value]")?.textContent).toBe(
      "Pick one",
    );
  });

  it("toggles multi-select tokens from the list and removes the last one with Backspace", () => {
    const actions: BlockKitAction[] = [];
    render(
      <BlockKit
        data={{
          blocks: [
            {
              type: "input",
              label: { type: "plain_text", text: "Teams" },
              element: {
                type: "multi_static_select",
                action_id: "teams",
                placeholder: { type: "plain_text", text: "Pick teams" },
                initial_options: [option("Alpha", "alpha")],
                options: [option("Alpha", "alpha"), option("Beta", "beta")],
              },
            },
          ],
        }}
        onAction={(action) => {
          actions.push(action);
        }}
      />,
    );
    const combobox = screen.getByRole("combobox", { name: "Teams" });
    fireEvent.keyDown(combobox, { key: "ArrowDown" });
    fireEvent.keyDown(combobox, { key: "ArrowDown" });
    fireEvent.keyDown(combobox, { key: "Enter" });
    expect(actions.at(-1)?.values).toEqual(["alpha", "beta"]);
    // Toggling a selected row removes it; Backspace on an empty query drops the last token.
    fireEvent.click(screen.getByRole("option", { name: "Alpha" }));
    expect(actions.at(-1)?.values).toEqual(["beta"]);
    fireEvent.keyDown(combobox, { key: "Backspace" });
    expect(actions.at(-1)?.values).toEqual([]);
    expect(screen.getByRole("listbox").getAttribute("aria-multiselectable")).toBe("true");
  });

  it("opens the overflow menu and dispatches the picked item's value", () => {
    const actions: BlockKitAction[] = [];
    render(
      <BlockKit
        data={{
          blocks: [
            {
              type: "actions",
              elements: [
                {
                  type: "overflow",
                  action_id: "more",
                  options: [option("Edit", "edit"), option("Archive", "archive")],
                },
              ],
            },
          ],
        }}
        onAction={(action) => {
          actions.push(action);
        }}
      />,
    );
    const button = screen.getByRole("button", { name: "More options" });
    expect(button.getAttribute("aria-haspopup")).toBe("menu");
    expect(screen.queryByRole("menu")).toBeNull();
    fireEvent.click(button);
    expect(button.getAttribute("aria-expanded")).toBe("true");
    const items = screen.getAllByRole("menuitem");
    expect(items.map((item) => item.textContent)).toEqual(["Edit", "Archive"]);
    fireEvent.click(items[1] as HTMLElement);
    expect(actions).toEqual([{ actionId: "more", type: "overflow", value: "archive" }]);
    expect(screen.queryByRole("menu")).toBeNull();

    fireEvent.click(button);
    fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" });
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("lists the 24 hours in the timepicker and accepts a typed time", () => {
    const actions: BlockKitAction[] = [];
    render(
      <BlockKit
        data={{
          blocks: [
            {
              type: "actions",
              elements: [{ type: "timepicker", action_id: "when", initial_time: "14:30" }],
            },
          ],
        }}
        onAction={(action) => {
          actions.push(action);
        }}
      />,
    );
    const combobox = screen.getByRole("combobox", { name: "Select a time" });
    expect(screen.getByText("2:30 PM")).toBeTruthy();
    fireEvent.mouseDown(combobox.parentElement as HTMLElement);
    const options = screen.getAllByRole("option");
    expect(options).toHaveLength(24);
    expect(options[0]?.textContent).toBe("12:00 AM");
    expect(options[23]?.textContent).toBe("11:00 PM");
    // The time list opens with no active row.
    expect(combobox.getAttribute("aria-activedescendant")).toBeNull();

    fireEvent.click(screen.getByRole("option", { name: "3:00 PM" }));
    expect(actions.at(-1)).toEqual({ actionId: "when", type: "timepicker", value: "15:00" });
    expect(screen.getByText("3:00 PM")).toBeTruthy();

    fireEvent.mouseDown(combobox.parentElement as HTMLElement);
    fireEvent.change(combobox, { target: { value: "9:15 pm" } });
    fireEvent.keyDown(combobox, { key: "Enter" });
    expect(actions.at(-1)?.value).toBe("21:15");
    expect(screen.getByText("9:15 PM")).toBeTruthy();

    // A row reached with the arrows wins over the (parseable) filter text.
    fireEvent.mouseDown(combobox.parentElement as HTMLElement);
    fireEvent.change(combobox, { target: { value: "9" } });
    expect(screen.getAllByRole("option").map((entry) => entry.textContent)).toEqual([
      "9:00 AM",
      "9:00 PM",
    ]);
    fireEvent.keyDown(combobox, { key: "ArrowDown" });
    fireEvent.keyDown(combobox, { key: "ArrowDown" });
    fireEvent.keyDown(combobox, { key: "Enter" });
    expect(actions.at(-1)?.value).toBe("21:00");
  });
});
