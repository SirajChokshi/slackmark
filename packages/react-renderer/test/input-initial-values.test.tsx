import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { BlockKit } from "../src/index.js";

interface CapturedRender {
  readonly html: string;
  readonly warnings: readonly (readonly unknown[])[];
}

function renderInput(element: Readonly<Record<string, unknown>>): CapturedRender {
  const warnings: unknown[][] = [];
  // React reports malformed DOM property values through this process boundary.
  // oxlint-disable-next-line no-console
  const consoleError = vi.spyOn(console, "error").mockImplementation((...arguments_: unknown[]) => {
    warnings.push(arguments_);
  });

  try {
    const html = renderToString(
      <BlockKit
        data={{
          blocks: [
            {
              type: "input",
              label: { type: "plain_text", text: "Value" },
              element,
            },
          ],
        }}
        surface="modal"
      />,
    );
    return { html, warnings };
  } finally {
    consoleError.mockRestore();
  }
}

const STRING_INPUTS = [
  {
    name: "single-line plain text",
    element: { type: "plain_text_input", action_id: "plain", initial_value: "Words" },
    expected: "Words",
  },
  {
    name: "multiline plain text",
    element: {
      type: "plain_text_input",
      action_id: "multiline",
      initial_value: "More words",
      multiline: true,
    },
    expected: "More words",
  },
  {
    name: "email",
    element: {
      type: "email_text_input",
      action_id: "email",
      initial_value: "person@example.com",
    },
    expected: "person@example.com",
  },
  {
    name: "URL",
    element: {
      type: "url_text_input",
      action_id: "url",
      initial_value: "https://example.com",
    },
    expected: "https://example.com",
  },
  {
    name: "number",
    element: {
      type: "number_input",
      action_id: "number",
      initial_value: "-10.25",
      is_decimal_allowed: true,
    },
    expected: "-10.25",
  },
] as const;

const MALFORMED_INITIAL_VALUES: readonly unknown[] = [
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

describe("text input initial values", () => {
  it.each(STRING_INPUTS)("preserves Slack string initial values for $name inputs", (testCase) => {
    const { html, warnings } = renderInput(testCase.element);
    const isMultiline = "multiline" in testCase.element && testCase.element.multiline === true;

    expect(html).toContain(
      isMultiline ? `>${testCase.expected}</textarea>` : `value="${testCase.expected}"`,
    );
    expect(warnings).toEqual([]);
  });

  it.each(STRING_INPUTS)(
    "omits malformed $name initial values without hiding the control",
    (testCase) => {
      const isMultiline = "multiline" in testCase.element && testCase.element.multiline === true;
      for (const initialValue of MALFORMED_INITIAL_VALUES) {
        const { html, warnings } = renderInput({
          ...testCase.element,
          initial_value: initialValue,
        });

        expect(html).toContain(isMultiline ? "<textarea" : "<input");
        expect(html).not.toContain("[object Object]");
        expect(html).not.toMatch(/\svalue="/);
        expect(warnings).toEqual([]);
      }
    },
  );

  it.each([
    {
      name: "plain_text_input",
      marker: 'type="text"',
      element: {
        type: "plain_text_input",
        action_id: "plain",
        initial_value: "Kept",
        initial_date: { malformed: true },
      },
    },
    {
      name: "email_text_input",
      marker: 'type="email"',
      element: {
        type: "email_text_input",
        action_id: "email",
        initial_value: "person@example.com",
        min_length: { malformed: true },
      },
    },
    {
      name: "url_text_input",
      marker: 'type="url"',
      element: {
        type: "url_text_input",
        action_id: "url",
        initial_value: "https://example.com",
        max_length: [true],
      },
    },
    {
      name: "number_input",
      marker: 'type="number"',
      element: {
        type: "number_input",
        action_id: "number",
        initial_value: "7",
        is_decimal_allowed: false,
        initial_date: { malformed: true },
      },
    },
    {
      name: "datepicker",
      marker: "<button",
      element: { type: "datepicker", action_id: "date", initial_value: { malformed: true } },
    },
    {
      name: "datetimepicker",
      marker: 'type="datetime-local"',
      element: {
        type: "datetimepicker",
        action_id: "datetime",
        initial_value: { malformed: true },
      },
    },
    {
      name: "timepicker",
      marker: 'type="time"',
      element: { type: "timepicker", action_id: "time", initial_value: { malformed: true } },
    },
    {
      name: "file_input",
      marker: 'type="file"',
      element: { type: "file_input", action_id: "file", initial_value: { malformed: true } },
    },
    {
      name: "rich_text_input",
      marker: 'role="textbox"',
      element: {
        type: "rich_text_input",
        action_id: "rich",
        initial_date: { malformed: true },
        initial_value: {
          type: "rich_text",
          elements: [
            {
              type: "rich_text_section",
              elements: [{ type: "text", text: "Rich value" }],
            },
          ],
        },
      },
    },
  ])("ignores unrelated malformed fields on $name", (testCase) => {
    const { html, warnings } = renderInput(testCase.element);

    expect(html).toContain(testCase.marker);
    expect(html).not.toContain("data-unhandled-element");
    expect(html).not.toContain("[object Object]");
    expect(warnings).toEqual([]);
  });
});
