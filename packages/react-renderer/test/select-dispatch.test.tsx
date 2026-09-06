import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { BlockKit } from "../src/index.js";

const option = (label: string, value: string) => ({
  text: { type: "plain_text" as const, text: label },
  value,
});

describe("select and interactive dispatch", () => {
  it.each([
    {
      name: "static_select",
      element: {
        type: "static_select",
        action_id: "single",
        placeholder: { type: "plain_text", text: "Pick one" },
        initial_option: option("Beta", "beta"),
        options: [option("Alpha", "alpha"), option("Beta", "beta")],
      },
      label: "Pick one",
      selected: ["beta"],
      multiple: false,
    },
    {
      name: "multi_users_select",
      element: {
        type: "multi_users_select",
        action_id: "users",
        placeholder: { type: "plain_text", text: "People" },
        initial_users: ["U1", "U2"],
      },
      label: "People",
      selected: ["U1", "U2"],
      multiple: true,
    },
  ])("keeps $name initial values and multi flag", (testCase) => {
    render(
      <BlockKit
        data={{
          blocks: [{ type: "actions", elements: [testCase.element] }],
        }}
      />,
    );
    // Single selects are comboboxes over a listbox that appears on open; a
    // multi select in an actions block is a summary button whose dialog holds
    // the combobox. The list reports multi selection through
    // aria-multiselectable and the initial picks through aria-selected.
    if (testCase.multiple) {
      const summary = screen.getByRole("button", { name: testCase.label });
      expect(summary.getAttribute("aria-haspopup")).toBe("dialog");
      fireEvent.click(summary);
      fireEvent.mouseDown(
        screen.getByRole("dialog").querySelector("[data-select-face]") as HTMLElement,
      );
    } else {
      const control = screen.getByRole("combobox", { name: testCase.label });
      expect(control.getAttribute("aria-haspopup")).toBe("listbox");
      fireEvent.mouseDown(control.parentElement as HTMLElement);
    }
    const list = screen.getByRole("listbox", { name: testCase.label });
    expect(list.getAttribute("aria-multiselectable")).toBe(testCase.multiple ? "true" : null);
    const selected = screen
      .getAllByRole("option")
      .filter((option) => option.getAttribute("aria-selected") === "true")
      .map((option) => option.getAttribute("data-option-value"));
    expect(selected).toEqual(testCase.selected);
  });

  it("renders actions image elements instead of unhandled fallback", () => {
    render(
      <BlockKit
        data={{
          blocks: [
            {
              type: "actions",
              elements: [
                {
                  type: "image",
                  image_url: "https://example.test/action.png",
                  alt_text: "Action shot",
                },
              ],
            },
          ],
        }}
      />,
    );
    const image = screen.getByRole("img", { name: "Action shot" });
    expect(image.tagName).toBe("IMG");
    expect(image.getAttribute("src")).toBe("https://example.test/action.png");
    expect(document.querySelector("[data-unhandled-element]")).toBeNull();
  });

  it("falls back for unknown types including multi_ prefix junk", () => {
    const { container } = render(
      <BlockKit
        data={{
          blocks: [
            {
              type: "actions",
              elements: [
                { type: "future_widget", action_id: "x" },
                { type: "multi_fake_select", action_id: "y", initial_users: ["U1"] },
              ],
            },
          ],
        }}
      />,
    );
    expect(container.querySelector('[data-unhandled-element="future_widget"]')).toBeTruthy();
    expect(container.querySelector('[data-unhandled-element="multi_fake_select"]')).toBeTruthy();
    expect(container.querySelector("select")).toBeNull();
  });

  it("drops the placeholder class after a choice is picked", () => {
    render(
      <BlockKit
        data={{
          blocks: [
            {
              type: "actions",
              elements: [
                {
                  type: "static_select",
                  action_id: "empty",
                  placeholder: { type: "plain_text", text: "Choose one" },
                  options: [option("Alpha", "alpha"), option("Beta", "beta")],
                },
                {
                  type: "static_select",
                  action_id: "filled",
                  placeholder: { type: "plain_text", text: "Already chosen" },
                  initial_option: option("Alpha", "alpha"),
                  options: [option("Alpha", "alpha"), option("Beta", "beta")],
                },
              ],
            },
          ],
        }}
      />,
    );
    const empty = screen.getByRole("combobox", { name: "Choose one" });
    const filled = screen.getByRole("combobox", { name: "Already chosen" });
    // The visible value lives on the aria-hidden face beside the control; a
    // placeholder face carries the faded style until a pick lands.
    const faceValue = (control: HTMLElement): HTMLElement | null =>
      control.parentElement?.querySelector<HTMLElement>("[data-select-value]") ?? null;
    expect(faceValue(empty)?.textContent).toBe("Choose one");
    expect(faceValue(empty)?.className).not.toBe(faceValue(filled)?.className);
    fireEvent.mouseDown(empty.parentElement as HTMLElement);
    fireEvent.click(screen.getByRole("option", { name: "Alpha" }));
    expect(empty.getAttribute("aria-expanded")).toBe("false");
    expect(faceValue(empty)?.textContent).toBe("Alpha");
    expect(faceValue(empty)?.className).toBe(faceValue(filled)?.className);
  });
});
