import { describe, expect, it } from "vitest";

import { BlockKitInvariantError, parseBlockKitData } from "../src/index.js";

function parseInput(element: Readonly<Record<string, unknown>>): void {
  parseBlockKitData(
    {
      blocks: [
        {
          type: "input",
          label: { type: "plain_text", text: "Value" },
          element,
        },
      ],
    },
    "modal",
  );
}

const RICH_TEXT_VALUE = {
  type: "rich_text",
  elements: [
    {
      type: "rich_text_section",
      elements: [{ type: "text", text: "Rich value" }],
    },
  ],
} as const;

const VALID_INPUTS: readonly Readonly<Record<string, unknown>>[] = [
  {
    type: "plain_text_input",
    action_id: "plain",
    initial_value: "Words",
    min_length: 0,
    max_length: 3000,
  },
  {
    type: "email_text_input",
    action_id: "email",
    initial_value: "person@example.com",
  },
  {
    type: "url_text_input",
    action_id: "url",
    initial_value: "https://example.com",
  },
  {
    type: "number_input",
    action_id: "number",
    initial_value: "-1.5",
    min_value: "-10.25",
    max_value: "100",
    is_decimal_allowed: true,
  },
  { type: "datepicker", action_id: "date", initial_date: "2026-07-28" },
  { type: "datetimepicker", action_id: "datetime", initial_date_time: 1_774_915_200 },
  {
    type: "timepicker",
    action_id: "time",
    initial_time: "23:30",
    timezone: "America/Los_Angeles",
  },
  { type: "file_input", action_id: "file", max_files: 10 },
  {
    type: "rich_text_input",
    action_id: "rich",
    initial_value: RICH_TEXT_VALUE,
  },
];

const MALFORMED_STRING_VALUES: readonly unknown[] = [
  7,
  true,
  false,
  [],
  [1, 2],
  { nested: true },
  null,
  Number.NaN,
  Number.POSITIVE_INFINITY,
  Number.NEGATIVE_INFINITY,
];

describe("input element strict validation", () => {
  it("accepts documented initial and bound types for every input discriminator", () => {
    for (const element of VALID_INPUTS) {
      expect(() => {
        parseInput(element);
      }).not.toThrow();
    }
  });

  it("accepts Slack date, time, timestamp, and timezone boundaries", () => {
    for (const element of [
      { type: "datepicker", initial_date: "0001-01-01" },
      { type: "datepicker", initial_date: "2000-02-29" },
      { type: "datepicker", initial_date: "9999-12-31" },
      { type: "timepicker", initial_time: "00:00", timezone: "UTC" },
      { type: "timepicker", initial_time: "23:59", timezone: "Asia/Kathmandu" },
      { type: "datetimepicker", initial_date_time: 1_000_000_000 },
      { type: "datetimepicker", initial_date_time: 9_999_999_999 },
    ]) {
      expect(() => {
        parseInput(element);
      }).not.toThrow();
    }
  });

  it("rejects impossible or incorrectly padded dates", () => {
    for (const initialDate of [
      "0000-01-01",
      "2023-02-29",
      "2024-02-30",
      "2024-04-31",
      "2024-00-01",
      "2024-13-01",
      "2024-01-00",
      "2024-01-32",
      "2024-1-01",
      "2024-01-1",
      "10000-01-01",
    ]) {
      expect(() => {
        parseInput({ type: "datepicker", initial_date: initialDate });
      }).toThrow(/initial_date: must be a real date in YYYY-MM-DD format/);
    }
  });

  it("rejects impossible or incorrectly padded times", () => {
    for (const initialTime of ["24:00", "23:60", "12:5", "1:05", "12:05:00", "-1:00", "00:-1"]) {
      expect(() => {
        parseInput({ type: "timepicker", initial_time: initialTime });
      }).toThrow(/initial_time: must be a time in HH:mm format/);
    }
  });

  it("requires exactly 10-digit Unix timestamps", () => {
    for (const initialDateTime of [999_999_999, 10_000_000_000, -1_000_000_000, 1_000_000_000.5]) {
      expect(() => {
        parseInput({ type: "datetimepicker", initial_date_time: initialDateTime });
      }).toThrow(/expected an integer|must be a 10-digit Unix timestamp/);
    }
  });

  it("rejects unknown timezone identifiers", () => {
    for (const timezone of ["", "Mars/Olympus", "America/Not_A_Zone", "UTC+08:00"]) {
      expect(() => {
        parseInput({ type: "timepicker", timezone });
      }).toThrow(/timezone: must not be empty|timezone: must be a valid IANA timezone identifier/);
    }
  });

  it.each([
    { type: "plain_text_input", action_id: "plain" },
    { type: "email_text_input", action_id: "email" },
    { type: "url_text_input", action_id: "url" },
    {
      type: "number_input",
      action_id: "number",
      is_decimal_allowed: true,
    },
  ])("rejects non-string initial values for $type", (element) => {
    for (const initialValue of MALFORMED_STRING_VALUES) {
      expect(() => {
        parseInput({ ...element, initial_value: initialValue });
      }).toThrow(/initial_value: expected a string/);
    }
  });

  it.each(["min_length", "max_length"] as const)(
    "requires finite integer plain-text %s values",
    (field) => {
      for (const value of [
        "7",
        true,
        false,
        [],
        [1, 2],
        { nested: true },
        null,
        Number.NaN,
        Number.POSITIVE_INFINITY,
        Number.NEGATIVE_INFINITY,
        1.5,
      ]) {
        expect(() => {
          parseInput({
            type: "plain_text_input",
            action_id: "plain",
            [field]: value,
          });
        }).toThrow(/expected a finite number|expected an integer/);
      }
    },
  );

  it("enforces documented plain-text length boundaries", () => {
    for (const element of [
      { type: "plain_text_input", min_length: 0, max_length: 1 },
      { type: "plain_text_input", min_length: 3000, max_length: 3000 },
    ]) {
      expect(() => {
        parseInput(element);
      }).not.toThrow();
    }

    for (const element of [
      { type: "plain_text_input", min_length: -1 },
      { type: "plain_text_input", min_length: 3001 },
      { type: "plain_text_input", max_length: 0 },
      { type: "plain_text_input", max_length: 3001 },
    ]) {
      expect(() => {
        parseInput(element);
      }).toThrow(/must be at least|must be at most/);
    }
  });

  it.each(["min_value", "max_value"] as const)(
    "requires Slack string number-input %s values",
    (field) => {
      for (const value of MALFORMED_STRING_VALUES) {
        expect(() => {
          parseInput({
            type: "number_input",
            action_id: "number",
            is_decimal_allowed: false,
            [field]: value,
          });
        }).toThrow(new RegExp(`${field}: expected a string`));
      }
    },
  );

  it("keeps existing strict initial-field behavior for the remaining input types", () => {
    for (const [element, field, malformedValue] of [
      [{ type: "datepicker", action_id: "date" }, "initial_date", 7],
      [{ type: "datetimepicker", action_id: "datetime" }, "initial_date_time", "7"],
      [{ type: "timepicker", action_id: "time" }, "initial_time", 7],
      [{ type: "rich_text_input", action_id: "rich" }, "initial_value", {}],
      [{ type: "file_input", action_id: "file" }, "max_files", "7"],
    ] as const) {
      expect(() => {
        parseInput({ ...element, [field]: malformedValue });
      }).toThrow(/expected/);
    }
  });

  it("ignores unrelated fields for forward-compatible input shapes", () => {
    for (const element of VALID_INPUTS) {
      expect(() => {
        parseInput({ ...element, future_field: { nested: true } });
      }).not.toThrow();
    }
  });

  it("rejects buttons and context-actions elements as illegal in input blocks", () => {
    const illegalElements: readonly Readonly<Record<string, unknown>>[] = [
      { type: "button", text: { type: "plain_text", text: "Go" } },
      { type: "overflow", options: [{ text: { type: "plain_text", text: "More" }, value: "1" }] },
      {
        type: "workflow_button",
        text: { type: "plain_text", text: "Start" },
        workflow: { trigger: { url: "https://example.com/hooks/1" } },
      },
      {
        type: "icon_button",
        icon: "trash",
        text: { type: "plain_text", text: "Delete" },
        action_id: "delete",
      },
      {
        type: "feedback_buttons",
        action_id: "feedback",
        positive_button: { text: { type: "plain_text", text: "Yes" }, value: "yes" },
        negative_button: { text: { type: "plain_text", text: "No" }, value: "no" },
      },
    ];

    for (const element of illegalElements) {
      try {
        parseInput(element);
        expect.unreachable();
      } catch (error) {
        expect(error).toBeInstanceOf(BlockKitInvariantError);
        if (error instanceof BlockKitInvariantError) {
          expect(error.code).toBe("invalid_value");
          expect(error.path).toBe("data.blocks[0].element.type");
          expect(error.message).toMatch(/not legal inside an input block/);
        }
      }
    }
  });
});
