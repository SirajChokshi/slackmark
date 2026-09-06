import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { BlockKit, type BlockKitAction, type BlockKitData } from "../src/index.js";

function iconNames(container: HTMLElement): readonly string[] {
  return Array.from(container.querySelectorAll("svg[data-icon]"), (svg) =>
    String(svg.getAttribute("data-icon")),
  );
}

describe("icon glyphs", () => {
  it("renders every icon as decorative currentColor SVG", () => {
    const data: BlockKitData = [
      {
        type: "actions",
        elements: [
          {
            type: "overflow",
            action_id: "more",
            options: [{ text: { type: "plain_text", text: "Edit" }, value: "edit" }],
          },
          { type: "datepicker", action_id: "date", initial_date: "2026-07-20" },
        ],
      },
    ];

    const { container } = render(<BlockKit data={data} />);
    const icons = Array.from(container.querySelectorAll("svg[data-icon]"));

    expect(icons.length).toBeGreaterThan(0);
    for (const icon of icons) {
      expect(icon.getAttribute("aria-hidden")).toBe("true");
      expect(icon.getAttribute("focusable")).toBe("false");
      expect(icon.getAttribute("stroke")).toBe("currentColor");
      expect(icon.getAttribute("viewBox")).toBe("0 0 24 24");
      expect(["none", "currentColor"]).toContain(icon.getAttribute("fill"));
    }
  });

  it("renders the overflow glyph while keeping the accessible name", () => {
    const data: BlockKitData = [
      {
        type: "actions",
        elements: [
          {
            type: "overflow",
            action_id: "more",
            options: [{ text: { type: "plain_text", text: "Edit" }, value: "edit" }],
          },
        ],
      },
    ];

    render(<BlockKit data={data} />);
    const button = screen.getByRole("button", { name: "More options" });

    expect(button.querySelector('svg[data-icon="ellipsis"]')).toBeTruthy();
  });

  it("gives single selects a chevron and leaves multi-select listboxes bare", () => {
    const options = [
      { text: { type: "plain_text" as const, text: "Alpha" }, value: "alpha" },
      { text: { type: "plain_text" as const, text: "Beta" }, value: "beta" },
    ];
    const data: BlockKitData = [
      {
        type: "actions",
        elements: [
          {
            type: "static_select",
            action_id: "single",
            placeholder: { type: "plain_text", text: "Pick one" },
            options,
          },
          {
            type: "multi_static_select",
            action_id: "multi",
            placeholder: { type: "plain_text", text: "Pick many" },
            options,
          },
        ],
      },
    ];

    render(<BlockKit data={data} />);
    const single = screen.getByRole("combobox", { name: "Pick one" });
    const multi = screen.getByRole("button", { name: "Pick many" });

    expect(single.parentElement?.querySelector('svg[data-icon="chevron-down"]')).toBeTruthy();
    // Multi selects paint a summary button or token field, never a chevron.
    expect(
      multi.closest("[data-select]")?.querySelector('svg[data-icon="chevron-down"]'),
    ).toBeNull();
  });

  it("renders calendar and chevron glyphs in the datepicker", () => {
    const data: BlockKitData = [
      {
        type: "actions",
        elements: [{ type: "datepicker", action_id: "date", initial_date: "2026-07-20" }],
      },
    ];

    render(<BlockKit data={data} />);
    const field = screen.getByRole("combobox", { name: "Select a date" }).closest("[data-picker]");

    expect(field?.querySelector('svg[data-icon="calendar"]')).toBeTruthy();
    // The caret is the calendar's trigger button.
    expect(
      screen
        .getByRole("button", { name: "Open calendar" })
        .querySelector('svg[data-icon="chevron-down"]'),
    ).toBeTruthy();
  });

  it("renders data_table chrome glyphs including pagination chevrons", () => {
    const data: BlockKitData = [
      {
        type: "data_table",
        caption: "People",
        page_size: 1,
        rows: [
          [{ type: "raw_text", text: "Name" }],
          [{ type: "raw_text", text: "Ada" }],
          [{ type: "raw_text", text: "Grace" }],
        ],
      },
    ];

    const { container } = render(<BlockKit data={data} />);
    const names = iconNames(container);

    expect(names).toContain("search");
    expect(names).toContain("expand");
    expect(names).toContain("ellipsis-vertical");
    expect(
      screen.getByRole("button", { name: "Previous page" }).querySelector("svg")?.dataset["icon"],
    ).toBe("chevron-left");
    expect(
      screen.getByRole("button", { name: "Next page" }).querySelector("svg")?.dataset["icon"],
    ).toBe("chevron-right");
  });

  it("maps alert levels onto Slack's glyph shapes", () => {
    const levels = [
      { level: undefined, icon: "slack-mark" },
      { level: "default", icon: "slack-mark" },
      { level: "info", icon: "info" },
      { level: "warning", icon: "triangle-alert" },
      { level: "error", icon: "triangle-alert" },
      { level: "success", icon: "circle-check" },
    ] as const;
    for (const { level, icon } of levels) {
      const { container, unmount } = render(
        <BlockKit
          data={[
            {
              type: "alert",
              text: { type: "plain_text", text: "Heads up" },
              ...(level === undefined ? {} : { level }),
            },
          ]}
        />,
      );
      expect(iconNames(container)).toEqual([icon]);
      unmount();
    }
  });

  it("maps task_card statuses onto status glyphs", () => {
    const statuses = [
      { status: "complete", icon: "circle-check-filled" },
      { status: "error", icon: "circle-alert" },
      { status: "in_progress", icon: "loader-circle" },
      { status: "pending", icon: "circle" },
    ] as const;
    for (const { status, icon } of statuses) {
      const { container, unmount } = render(
        <BlockKit data={[{ type: "task_card", task_id: "t1", title: "Research", status }]} />,
      );
      expect(iconNames(container)).toEqual([icon]);
      unmount();
    }
  });

  it("renders known icon_button names and preserves the raw-name fallback", () => {
    const data: BlockKitData = [
      {
        type: "context_actions",
        elements: [
          {
            type: "icon_button",
            icon: "trash",
            action_id: "delete",
            text: { type: "plain_text", text: "Delete" },
          },
          {
            type: "icon_button",
            icon: "sparkle_wand",
            action_id: "magic",
            text: { type: "plain_text", text: "Magic" },
          },
        ],
      },
    ];

    render(<BlockKit data={data} />);
    const known = screen.getByRole("button", { name: "Delete" });
    const unknown = screen.getByRole("button", { name: "Magic" });

    expect(known.querySelector('svg[data-icon="trash-2"]')).toBeTruthy();
    expect(unknown.querySelector("svg")).toBeNull();
    expect(unknown.textContent).toBe("sparkle_wand");
  });

  it("keeps inherited registry names as accessible action fallbacks", () => {
    const iconNames = ["__proto__", "constructor", "hasOwnProperty", "toString"] as const;
    const actions: BlockKitAction[] = [];
    const data: BlockKitData = [
      {
        type: "context_actions",
        block_id: "context-actions",
        elements: iconNames.map((icon) => ({
          type: "icon_button" as const,
          action_id: `action-${icon}`,
          icon,
          text: { type: "plain_text" as const, text: `Fallback ${icon}` },
        })),
      },
    ];

    render(
      <BlockKit
        data={data}
        onAction={(action) => {
          actions.push(action);
        }}
      />,
    );

    for (const icon of iconNames) {
      const button = screen.getByRole("button", { name: `Fallback ${icon}` });
      expect(button.querySelector("svg")).toBeNull();
      expect(button.textContent).toBe(icon);
      fireEvent.click(button);
    }
    expect(actions).toEqual(
      iconNames.map((icon) => ({
        actionId: `action-${icon}`,
        blockId: "context-actions",
        type: "icon_button",
      })),
    );
  });

  it("renders thumb glyphs for feedback buttons with their accessible names", () => {
    const actions: BlockKitAction[] = [];
    const data: BlockKitData = [
      {
        type: "context_actions",
        block_id: "feedback-block",
        elements: [
          {
            type: "feedback_buttons",
            action_id: "feedback",
            positive_button: {
              text: { type: "plain_text", text: "Good response" },
              value: "up",
            },
            negative_button: {
              text: { type: "plain_text", text: "Bad response" },
              value: "down",
            },
          },
        ],
      },
    ];

    render(
      <BlockKit
        data={data}
        onAction={(action) => {
          actions.push(action);
        }}
      />,
    );

    const positive = screen.getByRole("button", { name: "Good response" });
    const negative = screen.getByRole("button", { name: "Bad response" });
    expect(positive.querySelector('svg[data-icon="thumbs-up"]')).toBeTruthy();
    expect(negative.querySelector('svg[data-icon="thumbs-down"]')).toBeTruthy();
    fireEvent.click(positive);
    fireEvent.click(negative);
    expect(actions).toEqual([
      {
        actionId: "feedback",
        blockId: "feedback-block",
        type: "feedback_buttons",
        value: "up",
      },
      {
        actionId: "feedback",
        blockId: "feedback-block",
        type: "feedback_buttons",
        value: "down",
      },
    ]);
  });

  it("renders the file block paperclip", () => {
    const { container } = render(
      <BlockKit data={[{ type: "file", external_id: "F012345", source: "remote" }]} />,
    );

    expect(iconNames(container)).toEqual(["paperclip"]);
  });

  it("maps card slack_icon names and falls back to a generic glyph", () => {
    const card = {
      type: "card" as const,
      title: { type: "plain_text" as const, text: "Launch" },
    };
    const { container } = render(
      <BlockKit data={[{ ...card, slack_icon: { type: "icon", name: "rocket" } }]} />,
    );
    expect(iconNames(container)).toEqual(["rocket"]);

    const { container: receipt } = render(
      <BlockKit data={[{ ...card, slack_icon: { type: "icon", name: "receipt" } }]} />,
    );
    expect(iconNames(receipt)).toEqual(["receipt"]);

    const { container: computer } = render(
      <BlockKit data={[{ ...card, slack_icon: { type: "icon", name: "computer" } }]} />,
    );
    expect(iconNames(computer)).toEqual(["laptop"]);

    const { container: fallback } = render(
      <BlockKit data={[{ ...card, slack_icon: { type: "icon", name: "mystery_glyph" } }]} />,
    );
    expect(fallback.querySelector('[data-slack-icon="mystery_glyph"]')).toBeTruthy();
    expect(iconNames(fallback)).toEqual(["image"]);
  });

  it("overlays a play badge on video thumbnails", () => {
    const data: BlockKitData = [
      {
        type: "video",
        alt_text: "Demo video",
        thumbnail_url: "https://example.com/thumb.png",
        title: { type: "plain_text", text: "Demo" },
        video_url: "https://example.com/watch",
      },
    ];

    const { container } = render(<BlockKit data={data} />);

    expect(container.querySelector('svg[data-icon="play"]')?.getAttribute("fill")).toBe(
      "currentColor",
    );
  });

  it("shows an image placeholder glyph when an image has no source", () => {
    const data: BlockKitData = [
      {
        type: "image",
        alt_text: "Chart snapshot",
        slack_file: { id: "F999" },
      },
    ];

    render(<BlockKit data={data} />);
    const placeholder = screen.getByRole("img", { name: "Chart snapshot" });

    expect(placeholder.querySelector('svg[data-icon="image"]')).toBeTruthy();
  });

  it("marks collapsible containers with a rotating chevron", () => {
    const data: BlockKitData = [
      {
        type: "container",
        title: { type: "plain_text", text: "Deployment" },
        is_collapsible: true,
        child_blocks: [{ type: "divider" }],
      },
    ];

    const { container } = render(<BlockKit data={data} />);
    const marker = container.querySelector("summary [data-container-chevron]");

    expect(marker?.querySelector('svg[data-icon="chevron-right"]')).toBeTruthy();
    expect(marker?.getAttribute("aria-hidden")).toBe("true");
  });
});
