import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { BlockKit, type BlockKitAction } from "../src/index.js";

function option(text: string, value: string) {
  return { text: { type: "plain_text" as const, text }, value };
}

describe("confirmation dialogs", () => {
  it("asks before dispatching a button's action and honours deny, close and confirm", () => {
    const actions: BlockKitAction[] = [];
    render(
      <BlockKit
        data={{
          blocks: [
            {
              type: "actions",
              elements: [
                {
                  type: "button",
                  action_id: "delete",
                  text: { type: "plain_text", text: "Delete" },
                  style: "danger",
                  confirm: {
                    title: { type: "plain_text", text: "Are you sure?" },
                    text: { type: "mrkdwn", text: "This *cannot* be undone." },
                    confirm: { type: "plain_text", text: "Do it" },
                    deny: { type: "plain_text", text: "Stop" },
                    style: "danger",
                  },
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
    const button = screen.getByRole("button", { name: "Delete" });
    fireEvent.click(button);
    const dialog = screen.getByRole("alertdialog", { name: "Are you sure?" });
    // The Builder prints the text as written, mrkdwn markers included.
    expect(dialog.textContent).toContain("This *cannot* be undone.");
    expect(actions).toEqual([]);

    fireEvent.click(screen.getByRole("button", { name: "Stop" }));
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(actions).toEqual([]);

    fireEvent.click(button);
    fireEvent.keyDown(screen.getByRole("alertdialog"), { key: "Escape" });
    expect(screen.queryByRole("alertdialog")).toBeNull();

    fireEvent.click(button);
    fireEvent.click(screen.getByRole("button", { name: "Do it" }));
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(actions).toEqual([{ actionId: "delete", type: "button" }]);
  });

  it("falls back to Slack's default labels and applies a select's pick before asking", () => {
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
                  placeholder: { type: "plain_text", text: "Pick" },
                  confirm: { text: { type: "plain_text", text: "Switch option." } },
                  options: [option("One", "one"), option("Two", "two")],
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
    const combobox = screen.getByRole("combobox", { name: "Pick" });
    fireEvent.mouseDown(combobox.parentElement as HTMLElement);
    fireEvent.click(screen.getByRole("option", { name: "Two" }));
    // The face shows the pick at once (as in the Builder); only the dispatch waits.
    expect(combobox.parentElement?.querySelector("[data-select-value]")?.textContent).toBe("Two");
    const dialog = screen.getByRole("alertdialog");
    expect(dialog.querySelector("h1")?.textContent).toBe("");
    expect(screen.getByRole("button", { name: "Cancel" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "OK" }));
    expect(actions).toEqual([{ actionId: "pick", type: "static_select", value: "two" }]);
  });

  it("gates checkboxes, overflow items and icon buttons the same way", () => {
    const actions: BlockKitAction[] = [];
    const confirm = { text: { type: "plain_text" as const, text: "Sure?" } };
    render(
      <BlockKit
        data={{
          blocks: [
            {
              type: "actions",
              elements: [
                {
                  type: "checkboxes",
                  action_id: "boxes",
                  options: [option("Alpha", "alpha")],
                  confirm,
                },
                {
                  type: "overflow",
                  action_id: "more",
                  options: [option("Edit", "edit")],
                  confirm,
                },
              ],
            },
            {
              type: "context_actions",
              elements: [
                {
                  type: "icon_button",
                  action_id: "trash",
                  icon: "trash",
                  text: { type: "plain_text", text: "Delete" },
                  confirm,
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
    fireEvent.click(screen.getByRole("checkbox", { name: "Alpha" }));
    fireEvent.click(screen.getByRole("button", { name: "OK" }));
    fireEvent.click(screen.getByRole("button", { name: "More options" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Edit" }));
    fireEvent.click(screen.getByRole("button", { name: "OK" }));
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(actions.map((action) => action.actionId)).toEqual(["boxes", "more"]);
  });
});
