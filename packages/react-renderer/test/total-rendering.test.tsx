import { fireEvent, render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { BlockKit, type BlockKitAction } from "../src/index.js";
import { mulberry32 } from "./mulberry32.js";

function pick<T>(random: () => number, values: readonly T[]): T {
  const index = Math.floor(random() * values.length);
  return values[index] as T;
}

const PLAIN = { type: "plain_text", text: "Label" } as const;
const OPTION = { text: PLAIN, value: "v" } as const;
const OBJECT_PROTOTYPE_NAMES = [
  "constructor",
  "__defineGetter__",
  "__defineSetter__",
  "hasOwnProperty",
  "__lookupGetter__",
  "__lookupSetter__",
  "isPrototypeOf",
  "propertyIsEnumerable",
  "toString",
  "valueOf",
  "__proto__",
  "toLocaleString",
] as const;
const RICH = {
  type: "rich_text",
  elements: [{ type: "rich_text_section", elements: [{ type: "text", text: "rt" }] }],
} as const;

/**
 * Only primitives are legal React children. Every leaf string in a payload is
 * attacker-controlled, so replacing one with an object must degrade to the
 * visible fallback rather than crash the whole tree (react-blockkit ships as a
 * renderer for untrusted Block Kit JSON).
 */
const SEED_BLOCKS: readonly Record<string, unknown>[] = [
  { type: "actions", elements: [{ type: "button", text: PLAIN, action_id: "a" }] },
  { type: "alert", text: { type: "mrkdwn", text: "alert" }, level: "warning" },
  { type: "card", title: PLAIN, body: PLAIN, actions: [{ type: "button", text: PLAIN }] },
  { type: "carousel", elements: [{ type: "card", title: PLAIN }] },
  { type: "container", title: PLAIN, child_blocks: [{ type: "divider" }] },
  { type: "context", elements: [PLAIN] },
  {
    type: "context_actions",
    elements: [{ type: "icon_button", icon: "trash", text: PLAIN, action_id: "i" }],
  },
  {
    type: "context_actions",
    elements: [
      {
        type: "feedback_buttons",
        action_id: "feedback",
        positive_button: { text: PLAIN, value: "up" },
        negative_button: { text: PLAIN, value: "down" },
      },
    ],
  },
  {
    type: "data_table",
    caption: "cap",
    rows: [[{ type: "raw_text", text: "H" }], [{ type: "raw_number", value: 1, text: "1" }]],
  },
  {
    type: "data_visualization",
    title: "chart",
    chart: { type: "pie", segments: [{ label: "A", value: 1 }] },
  },
  { type: "divider" },
  { type: "file", source: "remote", external_id: "F1" },
  { type: "header", text: PLAIN, level: 2 },
  { type: "image", image_url: "https://e.com/i.png", alt_text: "alt" },
  {
    type: "input",
    label: PLAIN,
    hint: PLAIN,
    element: { type: "plain_text_input", action_id: "p" },
  },
  { type: "markdown", text: "**md**" },
  {
    type: "plan",
    title: "plan",
    tasks: [{ type: "task_card", task_id: "t", title: "T", status: "pending" }],
  },
  RICH,
  {
    type: "section",
    text: { type: "mrkdwn", text: "sec" },
    accessory: { type: "overflow", options: [OPTION] },
  },
  { type: "table", rows: [[{ type: "raw_text", text: "H" }], [{ type: "raw_text", text: "R" }]] },
  { type: "task_card", task_id: "t", title: "T", status: "complete", details: RICH },
  {
    type: "video",
    video_url: "https://e.com/v",
    thumbnail_url: "https://e.com/t.png",
    alt_text: "v",
    title: PLAIN,
    provider_name: "p",
  },
];

const SEED_ELEMENTS: readonly Record<string, unknown>[] = [
  { type: "button", text: PLAIN, action_id: "b" },
  { type: "checkboxes", options: [OPTION], action_id: "c" },
  { type: "radio_buttons", options: [OPTION], action_id: "r" },
  { type: "overflow", options: [OPTION], action_id: "o" },
  { type: "static_select", options: [OPTION], action_id: "s" },
  { type: "multi_static_select", options: [OPTION], action_id: "ms" },
  { type: "external_select", action_id: "es" },
  { type: "multi_external_select", initial_options: [OPTION], action_id: "mes" },
  { type: "users_select", initial_user: "U1", action_id: "us" },
  { type: "multi_users_select", initial_users: ["U1"], action_id: "mus" },
  { type: "channels_select", initial_channel: "C1", action_id: "cs" },
  { type: "multi_channels_select", initial_channels: ["C1"], action_id: "mcs" },
  { type: "conversations_select", initial_conversation: "D1", action_id: "cvs" },
  {
    type: "multi_conversations_select",
    initial_conversations: ["D1"],
    action_id: "mcvs",
  },
  { type: "datepicker", initial_date: "2026-01-02", action_id: "dp" },
  { type: "datetimepicker", initial_date_time: 1700000000, action_id: "dtp" },
  { type: "timepicker", initial_time: "10:30", action_id: "tp" },
  { type: "plain_text_input", action_id: "pti", placeholder: PLAIN },
  { type: "email_text_input", action_id: "eti", placeholder: PLAIN },
  { type: "url_text_input", action_id: "uti", placeholder: PLAIN },
  { type: "number_input", action_id: "ni", is_decimal_allowed: false },
  { type: "file_input", action_id: "fi", filetypes: ["pdf"], max_files: 2 },
  { type: "rich_text_input", action_id: "rti", initial_value: RICH },
  { type: "image", image_url: "https://e.com/action.png", alt_text: "Action image" },
  {
    type: "workflow_button",
    text: PLAIN,
    action_id: "wb",
    workflow: { trigger: { url: "https://slack.com/x" } },
  },
];

function leafPaths(value: unknown, prefix: string, out: string[]): void {
  if (typeof value === "string") {
    out.push(prefix);
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((entry, index) => {
      leafPaths(entry, `${prefix}[${String(index)}]`, out);
    });
    return;
  }
  if (typeof value === "object" && value !== null) {
    for (const [key, entry] of Object.entries(value)) {
      leafPaths(entry, prefix === "" ? key : `${prefix}.${key}`, out);
    }
  }
}

function withObjectAt(seed: Record<string, unknown>, path: string): unknown {
  const clone: unknown = JSON.parse(JSON.stringify(seed));
  const segments = path.split(/\.|\[|\]/).filter((segment) => segment !== "");
  let cursor = clone as Record<string, unknown>;
  for (const segment of segments.slice(0, -1)) {
    cursor = cursor[segment] as Record<string, unknown>;
  }
  cursor[segments[segments.length - 1] as string] = { hostile: true };
  return clone;
}

describe("total rendering", () => {
  it("never crashes when any leaf string is an object instead", () => {
    const crashes: string[] = [];
    for (const seed of [
      ...SEED_BLOCKS,
      ...SEED_ELEMENTS.map((element) => ({
        type: "actions",
        elements: [element],
      })),
    ]) {
      const paths: string[] = [];
      leafPaths(seed, "", paths);
      for (const path of paths) {
        if (path === "type" || path.endsWith(".type")) {
          continue;
        }
        try {
          const html = renderToString(<BlockKit data={[withObjectAt(seed, path)]} />);
          if (html.includes("[object Object]")) {
            crashes.push(`${String(seed["type"])}.${path}: stringified object`);
          }
        } catch (error) {
          crashes.push(`${String(seed["type"])}.${path}: ${String(error).slice(0, 80)}`);
        }
      }
    }
    expect(crashes).toEqual([]);
  });

  it("never throws on 300 seeded mutations across all three surfaces", () => {
    const HOSTILE: readonly unknown[] = [
      null,
      undefined,
      0,
      -1,
      Number.NaN,
      "",
      "x".repeat(3000),
      "\u0000\u0001",
      true,
      [],
      {},
      { type: "plain_text" },
      [null],
    ];
    const crashes: string[] = [];
    for (let seed = 1; seed <= 300; seed += 1) {
      const random = mulberry32(seed * 2654435761);
      const block: Record<string, unknown> = { ...pick(random, SEED_BLOCKS) };
      const keys = Object.keys(block).filter((key) => key !== "type");
      if (keys.length > 0) {
        block[pick(random, keys)] = pick(random, HOSTILE);
      }
      if (random() < 0.5) {
        block["elements"] = [
          { ...pick(random, SEED_ELEMENTS), placeholder: pick(random, HOSTILE) },
        ];
      }
      for (const surface of ["message", "modal", "home"] as const) {
        try {
          const html = renderToString(<BlockKit data={[block]} surface={surface} />);
          if (html.includes("[object Object]")) {
            crashes.push(`seed ${String(seed)} ${surface}: stringified object`);
          }
        } catch (error) {
          crashes.push(`seed ${String(seed)} ${surface}: ${String(error).slice(0, 80)}`);
        }
      }
    }
    expect(crashes).toEqual([]);
  });

  it("scopes select and input guards to fields used by each discriminator", () => {
    const cases = [
      { type: "static_select", unrelatedField: "initial_user" },
      { type: "multi_static_select", unrelatedField: "initial_users" },
      { type: "external_select", unrelatedField: "initial_channel" },
      { type: "multi_external_select", unrelatedField: "initial_channels" },
      { type: "users_select", unrelatedField: "options" },
      { type: "multi_users_select", unrelatedField: "option_groups" },
      { type: "channels_select", unrelatedField: "initial_conversation" },
      { type: "multi_channels_select", unrelatedField: "initial_conversations" },
      { type: "conversations_select", unrelatedField: "initial_user" },
      { type: "multi_conversations_select", unrelatedField: "initial_users" },
      { type: "plain_text_input", unrelatedField: "initial_date" },
      { type: "email_text_input", unrelatedField: "filetypes" },
      { type: "url_text_input", unrelatedField: "initial_time" },
      { type: "number_input", unrelatedField: "initial_date_time" },
      { type: "datepicker", unrelatedField: "initial_value" },
      { type: "datetimepicker", unrelatedField: "initial_time" },
      { type: "timepicker", unrelatedField: "initial_date" },
      { type: "file_input", unrelatedField: "initial_value" },
      { type: "rich_text_input", unrelatedField: "filetypes" },
    ] as const;
    const hostileValues: readonly unknown[] = [null, true, 42, [], { malformed: true }];
    const failures: string[] = [];

    for (const { type, unrelatedField } of cases) {
      const element = SEED_ELEMENTS.find((candidate) => candidate["type"] === type);
      if (element === undefined) {
        failures.push(`${type}: missing seed`);
        continue;
      }
      for (const hostileValue of hostileValues) {
        const html = renderToString(
          <BlockKit
            data={[
              {
                type: "actions",
                elements: [{ ...element, [unrelatedField]: hostileValue }],
              },
            ]}
          />,
        );
        if (html.includes("data-unhandled-element")) {
          failures.push(`${type}.${unrelatedField}`);
        }
      }
    }

    expect(failures).toEqual([]);
  });

  it("degrades a non-string file external_id to the visible fallback", () => {
    const { container } = render(
      <BlockKit data={[{ type: "file", source: "remote", external_id: { id: "F1" } }]} />,
    );
    expect(container.querySelector('[data-block-type="file"]')).toBeTruthy();
    expect(container.textContent).toContain("Remote file");
  });

  it("degrades object table cells to the visible fallback", () => {
    const { container } = render(
      <BlockKit
        data={[
          { type: "table", rows: [[{ type: "raw_text", text: { a: 1 } }]] },
          {
            type: "data_table",
            caption: "c",
            rows: [[{ type: "raw_text", text: "H" }], [{ type: "raw_number", value: { a: 1 } }]],
          },
        ]}
      />,
    );
    expect(container.textContent).toContain("Unsupported table cell");
    expect(container.textContent).not.toContain("[object Object]");
  });

  it("degrades a context_actions icon_button with a non-string icon", () => {
    const { container } = render(
      <BlockKit
        data={[
          {
            type: "context_actions",
            elements: [{ type: "icon_button", icon: { name: "trash" }, text: PLAIN }],
          },
        ]}
      />,
    );
    expect(container.querySelector("[data-unhandled-element]")).toBeTruthy();
    expect(container.textContent).not.toContain("[object Object]");
  });

  it("degrades interactive discriminator names inherited from Object.prototype", () => {
    // Five elements per block: an actions block folds the rest behind "+ N more".
    const blocks = [];
    for (let index = 0; index < OBJECT_PROTOTYPE_NAMES.length; index += 5) {
      blocks.push({
        type: "actions",
        elements: OBJECT_PROTOTYPE_NAMES.slice(index, index + 5).map((type) => ({ type })),
      });
    }
    const html = renderToString(<BlockKit data={blocks} />);

    for (const type of OBJECT_PROTOTYPE_NAMES) {
      expect(html).toContain(`data-unhandled-element="${type}"`);
      expect(html).toContain(`Unsupported Block Kit element: ${type}`);
    }
  });

  it("server-renders unknown icon names inherited from Object.prototype", () => {
    const crashes: string[] = [];
    for (const icon of OBJECT_PROTOTYPE_NAMES) {
      try {
        const html = renderToString(
          <BlockKit
            data={[
              {
                type: "context_actions",
                elements: [
                  {
                    type: "icon_button",
                    action_id: "future-icon",
                    icon,
                    text: PLAIN,
                  },
                ],
              },
            ]}
          />,
        );
        if (!html.includes(icon)) {
          crashes.push(`${icon}: missing readable fallback`);
        }
      } catch (error) {
        crashes.push(`${icon}: ${String(error).slice(0, 80)}`);
      }
    }

    expect(crashes).toEqual([]);
  });

  it("degrades chart discriminator names inherited from Object.prototype", () => {
    const html = renderToString(
      <BlockKit
        data={OBJECT_PROTOTYPE_NAMES.map((type) => ({
          type: "data_visualization",
          title: `Chart ${type}`,
          chart: {
            type,
            axis_config: { categories: [] },
            series: [],
          },
        }))}
      />,
    );

    for (const type of OBJECT_PROTOTYPE_NAMES) {
      expect(html).toContain(`data-unhandled-chart-type="${type}"`);
      expect(html).toContain(`Unsupported chart: ${type}`);
    }
  });

  it("keeps malformed callback and accessibility fields behind inert fallbacks", () => {
    const actions: BlockKitAction[] = [];
    const { container } = render(
      <BlockKit
        data={[
          {
            type: "actions",
            block_id: { malformed: true },
            elements: [
              { type: "button", action_id: { malformed: true }, text: PLAIN },
              {
                type: "button",
                action_id: "malformed-value",
                text: PLAIN,
                value: { malformed: true },
              },
              {
                type: "button",
                accessibility_label: { malformed: true },
                action_id: "malformed-label",
                text: PLAIN,
              },
              { type: "overflow", action_id: { malformed: true } },
              {
                type: "checkboxes",
                action_id: { malformed: true },
                options: [OPTION],
              },
              {
                type: "static_select",
                action_id: { malformed: true },
                options: [OPTION],
              },
              { type: "plain_text_input", action_id: { malformed: true } },
              {
                type: "button",
                action_id: "valid-callback",
                text: { type: "plain_text", text: "Valid callback" },
              },
            ],
          },
          {
            type: "context_actions",
            block_id: { malformed: true },
            elements: [
              {
                type: "icon_button",
                action_id: { malformed: true },
                icon: "trash",
                text: PLAIN,
              },
              {
                type: "icon_button",
                action_id: "malformed-icon-value",
                icon: "trash",
                text: PLAIN,
                value: { malformed: true },
              },
              {
                type: "icon_button",
                accessibility_label: { malformed: true },
                action_id: "malformed-icon-label",
                icon: "trash",
                text: PLAIN,
              },
              {
                type: "feedback_buttons",
                action_id: { malformed: true },
                positive_button: { text: PLAIN, value: "up" },
                negative_button: { text: PLAIN, value: "down" },
              },
              {
                type: "feedback_buttons",
                action_id: "malformed-feedback-value",
                positive_button: { text: PLAIN, value: { malformed: true } },
                negative_button: { text: PLAIN, value: "down" },
              },
            ],
          },
        ]}
        onAction={(action) => {
          actions.push(action);
        }}
      />,
    );

    // The actions block shows five elements and folds the other three.
    expect(container.querySelectorAll("[data-unhandled-element]")).toHaveLength(10);
    fireEvent.click(screen.getByRole("button", { name: "+ 3 more" }));
    expect(container.querySelectorAll("[data-unhandled-element]")).toHaveLength(12);
    expect(container.textContent).not.toContain("[object Object]");
    expect(container.querySelector('[aria-label="[object Object]"]')).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Valid callback" }));
    expect(actions).toEqual([{ actionId: "valid-callback", type: "button" }]);
  });

  it("keeps a non-string block_id out of the DOM attribute", () => {
    const html = renderToString(<BlockKit data={[{ type: "section", block_id: { a: 1 } }]} />);
    expect(html).not.toContain("[object Object]");
  });
});
