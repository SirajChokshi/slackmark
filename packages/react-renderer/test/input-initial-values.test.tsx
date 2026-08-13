import { describe, expect, it } from "vitest";

import { renderInputElement } from "./render-input.js";

const STRING_INPUTS = [
  {
    name: "single-line plain text",
    element: { type: "plain_text_input", action_id: "plain", initial_value: "Words" },
    expected: "Words",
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
    const { html, warnings } = renderInputElement(testCase.element, "modal");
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
        const { html, warnings } = renderInputElement(
          {
            ...testCase.element,
            initial_value: initialValue,
          },
          "modal",
        );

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
      name: "datepicker",
      marker: "<button",
      element: { type: "datepicker", action_id: "date", initial_value: { malformed: true } },
    },
  ])("ignores unrelated malformed fields on $name", (testCase) => {
    const { html, warnings } = renderInputElement(testCase.element, "modal");

    expect(html).toContain(testCase.marker);
    expect(html).not.toContain("data-unhandled-element");
    expect(html).not.toContain("[object Object]");
    expect(warnings).toEqual([]);
  });
});
