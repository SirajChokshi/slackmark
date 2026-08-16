import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { BlockKit } from "../src/index.js";

const option = (label: string, value: string) => ({
  text: { type: "plain_text" as const, text: label },
  value,
});

describe("select and interactive dispatch", () => {
  it("keeps static_select initial values on the native single dropdown", () => {
    render(
      <BlockKit
        data={{
          blocks: [
            {
              type: "actions",
              elements: [
                {
                  type: "static_select",
                  action_id: "single",
                  placeholder: { type: "plain_text", text: "Pick one" },
                  initial_option: option("Beta", "beta"),
                  options: [option("Alpha", "alpha"), option("Beta", "beta")],
                },
              ],
            },
          ],
        }}
      />,
    );
    const control = screen.getByRole<HTMLSelectElement>("combobox", { name: "Pick one" });
    expect(control.multiple).toBe(false);
    expect(Array.from(control.selectedOptions, (entry) => entry.value)).toEqual(["beta"]);
  });

  it("renders multi_users_select initial users as removable tokens", () => {
    render(
      <BlockKit
        data={{
          blocks: [
            {
              type: "actions",
              elements: [
                {
                  type: "multi_users_select",
                  action_id: "users",
                  placeholder: { type: "plain_text", text: "People" },
                  initial_users: ["U1", "U2"],
                },
              ],
            },
          ],
        }}
      />,
    );
    const control = screen.getByRole("combobox", { name: "People" });
    expect(control.getAttribute("data-element-type")).toBe("multi_users_select");
    expect(control.textContent).toContain("U1");
    expect(control.textContent).toContain("U2");
    expect(screen.getByRole("button", { name: "Remove U1" })).toBeTruthy();

    fireEvent.click(control);
    const menu = screen.getByRole("listbox", { name: "People" });
    expect(menu.getAttribute("aria-multiselectable")).toBe("true");
    expect(
      screen.getAllByRole("option").map((entry) => entry.getAttribute("aria-selected")),
    ).toEqual(["true", "true"]);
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
    const empty = screen.getByRole<HTMLSelectElement>("combobox", { name: "Choose one" });
    const filled = screen.getByRole<HTMLSelectElement>("combobox", { name: "Already chosen" });
    expect(empty.value).toBe("");
    expect(empty.className).not.toBe(filled.className);
    fireEvent.change(empty, { target: { value: "alpha" } });
    expect(empty.value).toBe("alpha");
    expect(empty.className).toBe(filled.className);
  });
});
