import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { BlockKit, type BlockKitAction, type BlockKitData } from "../src/index.js";

const option = (label: string, value: string) => ({
  text: { type: "plain_text" as const, text: label },
  value,
});

const CONFIRM = {
  title: { type: "plain_text" as const, text: "Are you sure?" },
  text: { type: "plain_text" as const, text: "This runs the action." },
  confirm: { type: "plain_text" as const, text: "Do it" },
  deny: { type: "plain_text" as const, text: "Stop" },
};

function actionsData(element: Record<string, unknown>): BlockKitData {
  return [{ type: "actions", elements: [element] }] as unknown as BlockKitData;
}

describe("confirmation dialogs", () => {
  it("gates a button action behind the dialog and fires on confirm", () => {
    const actions: BlockKitAction[] = [];
    render(
      <BlockKit
        data={actionsData({
          type: "button",
          action_id: "guarded",
          text: { type: "plain_text", text: "Delete" },
          confirm: CONFIRM,
        })}
        onAction={(action) => {
          actions.push(action);
        }}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    expect(actions).toEqual([]);

    const dialog = screen.getByRole("dialog");
    expect(dialog.textContent).toContain("Are you sure?");
    expect(dialog.textContent).toContain("This runs the action.");

    fireEvent.click(within(dialog).getByRole("button", { name: "Do it" }));
    expect(actions).toEqual([{ actionId: "guarded", type: "button" }]);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("keeps the action unfired and the dialog closed after deny", () => {
    const actions: BlockKitAction[] = [];
    render(
      <BlockKit
        data={actionsData({
          type: "button",
          action_id: "guarded",
          text: { type: "plain_text", text: "Delete" },
          confirm: CONFIRM,
        })}
        onAction={(action) => {
          actions.push(action);
        }}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Stop" }));

    expect(actions).toEqual([]);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("rolls a denied checkbox toggle back", () => {
    const actions: BlockKitAction[] = [];
    render(
      <BlockKit
        data={actionsData({
          type: "checkboxes",
          action_id: "checks",
          options: [option("Alpha", "alpha")],
          confirm: CONFIRM,
        })}
        onAction={(action) => {
          actions.push(action);
        }}
      />,
    );
    const checkbox = screen.getByRole<HTMLInputElement>("checkbox", { name: "Alpha" });
    fireEvent.click(checkbox);
    expect(checkbox.checked).toBe(false);

    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Stop" }));
    expect(checkbox.checked).toBe(false);
    expect(actions).toEqual([]);
  });

  it("applies a confirmed checkbox toggle", () => {
    const actions: BlockKitAction[] = [];
    render(
      <BlockKit
        data={actionsData({
          type: "checkboxes",
          action_id: "checks",
          options: [option("Alpha", "alpha")],
          confirm: CONFIRM,
        })}
        onAction={(action) => {
          actions.push(action);
        }}
      />,
    );
    const checkbox = screen.getByRole<HTMLInputElement>("checkbox", { name: "Alpha" });
    fireEvent.click(checkbox);
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Do it" }));

    expect(checkbox.checked).toBe(true);
    expect(actions).toEqual([{ actionId: "checks", type: "checkboxes", values: ["alpha"] }]);
  });

  it("snaps a denied single-select change back to the previous value", () => {
    const actions: BlockKitAction[] = [];
    render(
      <BlockKit
        data={actionsData({
          type: "static_select",
          action_id: "pick",
          placeholder: { type: "plain_text", text: "Pick" },
          initial_option: option("Alpha", "alpha"),
          options: [option("Alpha", "alpha"), option("Beta", "beta")],
          confirm: CONFIRM,
        })}
        onAction={(action) => {
          actions.push(action);
        }}
      />,
    );
    const select = screen.getByRole<HTMLSelectElement>("combobox", { name: "Pick" });
    fireEvent.change(select, { target: { value: "beta" } });
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Stop" }));

    expect(select.value).toBe("alpha");
    expect(actions).toEqual([]);
  });
});

describe("workflow_button", () => {
  it("renders full button chrome with the accessibility label", () => {
    render(
      <BlockKit
        data={actionsData({
          type: "workflow_button",
          text: { type: "plain_text", text: "Run it" },
          accessibility_label: "Run the intake workflow",
          style: "primary",
          workflow: { trigger: { url: "https://slack.com/shortcuts/x" } },
        })}
      />,
    );
    const plainRender = render(
      <BlockKit
        data={actionsData({
          type: "button",
          action_id: "plain",
          text: { type: "plain_text", text: "Plain" },
          style: "primary",
        })}
      />,
    );

    const workflowButton = screen.getByRole("button", { name: "Run the intake workflow" });
    const plainButton = within(plainRender.container).getByRole("button", { name: "Plain" });
    expect(workflowButton.className).toBe(plainButton.className);
  });

  it("shows its confirm dialog on click", () => {
    render(
      <BlockKit
        data={actionsData({
          type: "workflow_button",
          text: { type: "plain_text", text: "Run it" },
          confirm: CONFIRM,
          workflow: { trigger: { url: "https://slack.com/shortcuts/x" } },
        })}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Run it" }));
    expect(screen.getByRole("dialog")).toBeTruthy();
  });
});

describe("multi-select token field", () => {
  it("caps selection at max_selected_items and disables the rest", () => {
    const actions: BlockKitAction[] = [];
    render(
      <BlockKit
        data={actionsData({
          type: "multi_static_select",
          action_id: "multi",
          placeholder: { type: "plain_text", text: "Pick many" },
          max_selected_items: 1,
          options: [option("Alpha", "alpha"), option("Beta", "beta")],
        })}
        onAction={(action) => {
          actions.push(action);
        }}
      />,
    );
    fireEvent.click(screen.getByRole("combobox", { name: "Pick many" }));
    const menu = screen.getByRole("listbox", { name: "Pick many" });
    fireEvent.click(within(menu).getByRole("option", { name: "Alpha" }));
    expect(actions.at(-1)).toEqual({
      actionId: "multi",
      type: "multi_static_select",
      values: ["alpha"],
    });

    const beta = within(menu).getByRole("option", { name: "Beta" });
    expect(beta.getAttribute("aria-disabled")).toBe("true");
    fireEvent.click(beta);
    expect(actions).toHaveLength(1);
  });

  it("removes a token and reports the remaining values", () => {
    const actions: BlockKitAction[] = [];
    render(
      <BlockKit
        data={actionsData({
          type: "multi_static_select",
          action_id: "multi",
          placeholder: { type: "plain_text", text: "Pick many" },
          initial_options: [option("Alpha", "alpha"), option("Beta", "beta")],
          options: [option("Alpha", "alpha"), option("Beta", "beta")],
        })}
        onAction={(action) => {
          actions.push(action);
        }}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Remove Alpha" }));

    expect(actions.at(-1)).toEqual({
      actionId: "multi",
      type: "multi_static_select",
      values: ["beta"],
    });
    expect(screen.queryByRole("button", { name: "Remove Alpha" })).toBeNull();
  });

  it("shows the placeholder when nothing is selected and closes on outside press", () => {
    render(
      <BlockKit
        data={actionsData({
          type: "multi_users_select",
          action_id: "people",
          placeholder: { type: "plain_text", text: "People" },
        })}
      />,
    );
    const control = screen.getByRole("combobox", { name: "People" });
    expect(control.textContent).toBe("People");

    fireEvent.click(control);
    expect(screen.getByRole("listbox", { name: "People" })).toBeTruthy();
    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole("listbox", { name: "People" })).toBeNull();
  });
});

describe("overflow menu", () => {
  it("opens the option menu and fires the chosen value", () => {
    const actions: BlockKitAction[] = [];
    render(
      <BlockKit
        data={actionsData({
          type: "overflow",
          action_id: "more",
          options: [option("Edit", "edit"), option("Archive", "archive")],
        })}
        onAction={(action) => {
          actions.push(action);
        }}
      />,
    );
    const trigger = screen.getByRole("button", { name: "More options" });
    expect(screen.queryByRole("menu")).toBeNull();

    fireEvent.click(trigger);
    const menu = screen.getByRole("menu");
    fireEvent.click(within(menu).getByRole("menuitem", { name: "Archive" }));

    expect(actions).toEqual([{ actionId: "more", type: "overflow", value: "archive" }]);
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("renders URL options as safe links", () => {
    render(
      <BlockKit
        data={actionsData({
          type: "overflow",
          action_id: "more",
          options: [
            { ...option("Open docs", "docs"), url: "https://example.test/docs" },
            { ...option("Nope", "nope"), url: "javascript:alert(1)" },
          ],
        })}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "More options" }));
    const menu = screen.getByRole("menu");

    const link = within(menu).getByRole("menuitem", { name: "Open docs" });
    expect(link.tagName).toBe("A");
    expect(link.getAttribute("href")).toBe("https://example.test/docs");
    // Unsafe schemes degrade to plain menu buttons.
    expect(within(menu).getByRole("menuitem", { name: "Nope" }).tagName).toBe("BUTTON");
  });

  it("navigates a URL option only after confirm", () => {
    const assign = vi.fn<(url: string | URL) => void>();
    vi.stubGlobal("location", { assign });
    const actions: BlockKitAction[] = [];
    try {
      render(
        <BlockKit
          data={actionsData({
            type: "overflow",
            action_id: "more",
            confirm: CONFIRM,
            options: [
              { ...option("Open docs", "docs"), url: "https://example.test/docs" },
              option("Archive", "archive"),
            ],
          })}
          onAction={(action) => {
            actions.push(action);
          }}
        />,
      );
      fireEvent.click(screen.getByRole("button", { name: "More options" }));
      fireEvent.click(
        within(screen.getByRole("menu")).getByRole("menuitem", { name: "Open docs" }),
      );
      expect(actions).toEqual([]);
      expect(assign).not.toHaveBeenCalled();

      fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Do it" }));
      expect(actions).toEqual([{ actionId: "more", type: "overflow", value: "docs" }]);
      expect(assign).toHaveBeenCalledWith("https://example.test/docs");
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("does not navigate a URL option after deny", () => {
    const assign = vi.fn<(url: string | URL) => void>();
    vi.stubGlobal("location", { assign });
    try {
      render(
        <BlockKit
          data={actionsData({
            type: "overflow",
            action_id: "more",
            confirm: CONFIRM,
            options: [
              { ...option("Open docs", "docs"), url: "https://example.test/docs" },
              option("Archive", "archive"),
            ],
          })}
        />,
      );
      fireEvent.click(screen.getByRole("button", { name: "More options" }));
      fireEvent.click(
        within(screen.getByRole("menu")).getByRole("menuitem", { name: "Open docs" }),
      );
      fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Stop" }));
      expect(assign).not.toHaveBeenCalled();
      expect(screen.queryByRole("dialog")).toBeNull();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe("file input control", () => {
  it("adds picked files as removable chips up to max_files", () => {
    const actions: BlockKitAction[] = [];
    const { container } = render(
      <BlockKit
        data={[
          {
            type: "input",
            label: { type: "plain_text", text: "Files" },
            element: { type: "file_input", action_id: "files", max_files: 2 },
          },
        ]}
        onAction={(action) => {
          actions.push(action);
        }}
        surface="modal"
      />,
    );
    const input = container.querySelector<HTMLInputElement>('input[type="file"]');
    if (input === null) {
      throw new Error("file input missing");
    }
    expect(input.multiple).toBe(true);

    fireEvent.change(input, {
      target: {
        files: [
          new File(["a"], "a.png", { type: "image/png" }),
          new File(["b"], "b.png", { type: "image/png" }),
          new File(["c"], "c.png", { type: "image/png" }),
        ],
      },
    });
    expect(actions.at(-1)).toEqual({
      actionId: "files",
      type: "file_input",
      values: ["a.png", "b.png"],
    });

    fireEvent.click(screen.getByRole("button", { name: "Remove a.png" }));
    expect(actions.at(-1)).toEqual({ actionId: "files", type: "file_input", values: ["b.png"] });
  });

  it("limits accepted filetypes on the native input", () => {
    const { container } = render(
      <BlockKit
        data={[
          {
            type: "input",
            label: { type: "plain_text", text: "Files" },
            element: { type: "file_input", action_id: "files", filetypes: ["png", "jpg"] },
          },
        ]}
        surface="modal"
      />,
    );
    expect(container.querySelector('input[type="file"]')?.getAttribute("accept")).toBe(".png,.jpg");
  });

  it("drops chosen files whose extension is outside filetypes", () => {
    const actions: BlockKitAction[] = [];
    const { container } = render(
      <BlockKit
        data={[
          {
            type: "input",
            label: { type: "plain_text", text: "Files" },
            element: { type: "file_input", action_id: "files", filetypes: ["png", "jpg"] },
          },
        ]}
        onAction={(action) => {
          actions.push(action);
        }}
        surface="modal"
      />,
    );
    const input = container.querySelector<HTMLInputElement>('input[type="file"]');
    if (input === null) {
      throw new Error("file input missing");
    }
    fireEvent.change(input, {
      target: {
        files: [
          new File(["a"], "a.png", { type: "image/png" }),
          new File(["b"], "notes.txt", { type: "text/plain" }),
          new File(["c"], "photo.JPG", { type: "image/jpeg" }),
        ],
      },
    });
    expect(actions.at(-1)).toEqual({
      actionId: "files",
      type: "file_input",
      values: ["a.png", "photo.JPG"],
    });
    expect(screen.getByText("a.png")).toBeTruthy();
    expect(screen.getByText("photo.JPG")).toBeTruthy();
    expect(screen.queryByText("notes.txt")).toBeNull();
  });
});

describe("rich text input composer", () => {
  it("renders the formatting toolbar with working and honest-disabled tools", () => {
    render(
      <BlockKit
        data={[
          {
            type: "input",
            label: { type: "plain_text", text: "Notes" },
            element: {
              type: "rich_text_input",
              action_id: "notes",
              placeholder: { type: "plain_text", text: "Say something" },
            },
          },
        ]}
        surface="modal"
      />,
    );
    const toolbar = screen.getByRole("toolbar", { name: "Formatting" });
    expect(within(toolbar).getByRole("button", { name: "Bold" })).toBeTruthy();
    expect(within(toolbar).getByRole("button", { name: "Bulleted list" })).toBeTruthy();
    // Link/code have no editing command in the preview; they stay visibly disabled.
    expect(within(toolbar).getByRole("button", { name: "Link" })).toHaveProperty("disabled", true);

    expect(screen.getByRole("textbox").getAttribute("aria-placeholder")).toBe("Say something");
  });
});

describe("focus_on_load", () => {
  it("focuses a plain text input on mount", () => {
    render(
      <BlockKit
        data={[
          {
            type: "input",
            label: { type: "plain_text", text: "Name" },
            element: { type: "plain_text_input", action_id: "name", focus_on_load: true },
          },
        ]}
        surface="modal"
      />,
    );
    expect(document.activeElement).toBe(screen.getByRole("textbox", { name: "Name" }));
  });

  it("focuses the multi-select token field on mount", () => {
    render(
      <BlockKit
        data={actionsData({
          type: "multi_static_select",
          action_id: "multi",
          focus_on_load: true,
          placeholder: { type: "plain_text", text: "Pick many" },
          options: [option("Alpha", "alpha")],
        })}
      />,
    );
    expect(document.activeElement).toBe(screen.getByRole("combobox", { name: "Pick many" }));
  });

  it("focuses the datetime picker date pill on mount", () => {
    render(
      <BlockKit
        data={[
          {
            type: "input",
            label: { type: "plain_text", text: "When" },
            element: { type: "datetimepicker", action_id: "when", focus_on_load: true },
          },
        ]}
        surface="modal"
      />,
    );
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Select a date" }));
  });
});
