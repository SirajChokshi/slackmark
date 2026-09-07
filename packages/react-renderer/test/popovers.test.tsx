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
    expect(list.querySelectorAll("[role='presentation']")).toHaveLength(3);
    const options = screen.getAllByRole("option");
    expect(options.map((entry) => entry.textContent)).toEqual([
      "Clear selection",
      "AppleCrisp and sweetEnter",
      "Banana",
      "Carrot",
    ]);
    expect(combobox.getAttribute("aria-activedescendant")).toBe(options[1]?.id);
    expect(options[2]?.getAttribute("aria-selected")).toBe("true");

    fireEvent.click(options[0] as HTMLElement);
    expect(actions.at(-1)).toEqual({ actionId: "produce", type: "static_select", value: "" });
    expect(combobox.parentElement?.querySelector("[data-select-value]")?.textContent).toBe(
      "Pick produce",
    );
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

  it("opens the datepicker calendar, moves the cursor with arrows and picks a day", () => {
    const actions: BlockKitAction[] = [];
    render(
      <BlockKit
        data={{
          blocks: [
            {
              type: "actions",
              elements: [{ type: "datepicker", action_id: "day", initial_date: "2026-07-20" }],
            },
          ],
        }}
        onAction={(action) => {
          actions.push(action);
        }}
      />,
    );
    const combobox = screen.getByRole("combobox", { name: "Select a date" });
    expect(combobox.getAttribute("aria-haspopup")).toBe("dialog");
    expect(screen.queryByRole("dialog")).toBeNull();

    fireEvent.mouseDown(combobox.parentElement as HTMLElement);
    const calendar = screen.getByRole("dialog", { name: "July 2026" });
    const days = calendar.querySelectorAll("[data-date]");
    expect(days).toHaveLength(31);
    expect(days[0]?.getAttribute("data-date")).toBe("2026-07-01");
    expect(calendar.querySelector("[data-date='2026-07-20']")?.getAttribute("aria-pressed")).toBe(
      "true",
    );
    expect(calendar.querySelectorAll("thead th")).toHaveLength(7);

    fireEvent.click(screen.getByRole("button", { name: "Next month" }));
    expect(screen.getByRole("dialog", { name: "August 2026" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Previous year" }));
    expect(screen.getByRole("dialog", { name: "August 2025" })).toBeTruthy();

    fireEvent.keyDown(combobox, { key: "ArrowRight" });
    expect(screen.getByRole("dialog", { name: "July 2026" })).toBeTruthy();
    fireEvent.keyDown(combobox, { key: "Enter" });
    expect(actions).toEqual([{ actionId: "day", type: "datepicker", value: "2026-07-21" }]);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.querySelector("[data-picker='date'] [data-picker-value]")?.textContent).toBe(
      "07/21/2026",
    );

    fireEvent.mouseDown(combobox.parentElement as HTMLElement);
    fireEvent.click(
      screen.getByRole("dialog").querySelector("[data-date='2026-07-04']") as Element,
    );
    expect(actions.at(-1)?.value).toBe("2026-07-04");
    fireEvent.mouseDown(combobox.parentElement as HTMLElement);
    fireEvent.change(combobox, { target: { value: "12/25/2026" } });
    fireEvent.keyDown(combobox, { key: "Enter" });
    expect(actions.at(-1)?.value).toBe("2026-12-25");
  });

  it("opens the calendar from the caret trigger and closes it with Escape", () => {
    render(
      <BlockKit
        data={{
          blocks: [
            {
              type: "actions",
              elements: [{ type: "datepicker", action_id: "day" }],
            },
          ],
        }}
      />,
    );
    const trigger = screen.getByRole("button", { name: "Open calendar" });
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(trigger);
    const calendar = screen.getByRole("dialog");
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    expect(calendar.querySelector("[aria-current='date']")).toBeTruthy();
    expect(document.activeElement).toBe(calendar);
    const heading = calendar.getAttribute("aria-label");
    fireEvent.keyDown(calendar, { key: "PageDown" });
    expect(screen.getByRole("dialog").getAttribute("aria-label")).not.toBe(heading);
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole("combobox", { name: "Select a date" }));
  });

  it("returns focus to the date field when a trigger-opened calendar picks a day", () => {
    render(
      <BlockKit
        data={{
          blocks: [
            {
              type: "actions",
              elements: [{ type: "datepicker", action_id: "day", initial_date: "2026-07-20" }],
            },
          ],
        }}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Open calendar" }));
    expect(document.activeElement).toBe(screen.getByRole("dialog"));
    fireEvent.click(
      screen.getByRole("dialog").querySelector("[data-date='2026-07-04']") as Element,
    );
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole("combobox", { name: "Select a date" }));
  });

  it("lets focus leave the date field after a trigger-opened calendar closes", () => {
    render(
      <BlockKit
        data={{
          blocks: [
            {
              type: "actions",
              elements: [{ type: "datepicker", action_id: "day" }],
            },
          ],
        }}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Open calendar" }));
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    const combobox = screen.getByRole("combobox", { name: "Select a date" });
    expect(document.activeElement).toBe(combobox);

    const outside = document.createElement("button");
    document.body.appendChild(outside);
    outside.focus();
    fireEvent.blur(combobox, { relatedTarget: outside });
    expect(document.activeElement).toBe(outside);
    outside.remove();
  });

  it("initialises the calendar when typing opens an empty datepicker", () => {
    render(
      <BlockKit
        data={{
          blocks: [
            {
              type: "actions",
              elements: [{ type: "datepicker", action_id: "day" }],
            },
          ],
        }}
      />,
    );
    const combobox = screen.getByRole("combobox", { name: "Select a date" });
    fireEvent.change(combobox, { target: { value: "1" } });
    const calendar = screen.getByRole("dialog");
    const now = new Date();
    expect(calendar.getAttribute("aria-label")).toContain(String(now.getFullYear()));
    expect(calendar.querySelector("[aria-current='date']")).toBeTruthy();
    expect((combobox as HTMLInputElement).value).toBe("1");
  });

  it("keeps the dialog open when Escape closes its list, and returns focus to the button", () => {
    render(
      <BlockKit
        data={{
          blocks: [
            {
              type: "section",
              text: { type: "mrkdwn", text: "Pick" },
              accessory: {
                type: "multi_static_select",
                action_id: "teams",
                placeholder: { type: "plain_text", text: "Teams" },
                options: [option("Alpha", "alpha"), option("Beta", "beta")],
              },
            },
          ],
        }}
      />,
    );
    const summary = screen.getByRole("button", { name: "Teams" });
    fireEvent.click(summary);
    const dialog = screen.getByRole("dialog", { name: "Teams" });
    expect(document.activeElement).toBe(dialog);
    const field = screen.getByRole("combobox", { name: "Teams" });
    fireEvent.mouseDown(dialog.querySelector("[data-select-face]") as HTMLElement);
    expect(screen.getByRole("listbox")).toBeTruthy();
    fireEvent.keyDown(field, { key: "Escape" });
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(screen.getByRole("dialog")).toBeTruthy();
    fireEvent.keyDown(dialog, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(summary);
  });

  it("keeps the other half of a datetimepicker instant when one half is picked", () => {
    const actions: BlockKitAction[] = [];
    const initial = 1_774_186_200;
    render(
      <BlockKit
        data={{
          blocks: [
            {
              type: "actions",
              elements: [{ type: "datetimepicker", action_id: "when", initial_date_time: initial }],
            },
          ],
        }}
        onAction={(action) => {
          actions.push(action);
        }}
      />,
    );
    const [dateBox] = screen.getAllByRole("combobox", { name: "Select a date" });
    const [timeBox] = screen.getAllByRole("combobox", { name: "Select a time" });
    fireEvent.mouseDown(timeBox?.parentElement as HTMLElement);
    expect(screen.getAllByRole("option")[0]?.textContent).toBe("Clear selection");
    fireEvent.click(screen.getByRole("option", { name: "3:00 PM" }));
    expect(Number(actions.at(-1)?.value)).toBe(initial + 90 * 60);

    fireEvent.mouseDown(dateBox?.parentElement as HTMLElement);
    fireEvent.click(
      screen.getByRole("dialog").querySelector("[data-date='2026-03-23']") as Element,
    );
    expect(Number(actions.at(-1)?.value)).toBe(initial + 90 * 60 + 24 * 60 * 60);

    fireEvent.mouseDown(dateBox?.parentElement as HTMLElement);
    fireEvent.click(screen.getByRole("button", { name: "Clear selection" }));
    expect(actions.at(-1)?.value).toBe("");
    expect(document.querySelectorAll("[data-picker-value]")[0]?.textContent).toBe("Select a date");
  });

  it("prints long dates in 36px input-block fields and lets them be cleared", () => {
    const actions: BlockKitAction[] = [];
    render(
      <BlockKit
        data={{
          blocks: [
            {
              type: "input",
              label: { type: "plain_text", text: "Date" },
              element: { type: "datepicker", action_id: "day", initial_date: "2026-03-14" },
            },
          ],
        }}
        onAction={(action) => {
          actions.push(action);
        }}
        surface="home"
      />,
    );
    expect(document.querySelector("[data-picker-value]")?.textContent).toBe("March 14th, 2026");
    fireEvent.click(screen.getByRole("button", { name: "Open calendar" }));
    fireEvent.click(screen.getByRole("button", { name: "Clear selection" }));
    expect(actions.at(-1)).toEqual({ actionId: "day", type: "datepicker", value: "" });
    expect(document.querySelector("[data-picker-value]")?.textContent).toBe("Select a date");
    fireEvent.click(screen.getByRole("button", { name: "Open calendar" }));
    expect(screen.queryByRole("button", { name: "Clear selection" })).toBeNull();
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
    expect(combobox.getAttribute("aria-activedescendant")).toBeNull();

    fireEvent.click(screen.getByRole("option", { name: "3:00 PM" }));
    expect(actions.at(-1)).toEqual({ actionId: "when", type: "timepicker", value: "15:00" });
    expect(screen.getByText("3:00 PM")).toBeTruthy();

    fireEvent.mouseDown(combobox.parentElement as HTMLElement);
    fireEvent.change(combobox, { target: { value: "9:15 pm" } });
    fireEvent.keyDown(combobox, { key: "Enter" });
    expect(actions.at(-1)?.value).toBe("21:15");
    expect(screen.getByText("9:15 PM")).toBeTruthy();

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
