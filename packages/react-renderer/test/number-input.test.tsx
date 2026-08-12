import { describe, expect, it } from "vitest";

import { renderInputElement } from "./render-input.js";

function renderNumberInput(bounds: Readonly<Record<string, unknown>>) {
  return renderInputElement(
    {
      type: "number_input",
      action_id: "amount",
      initial_value: "7",
      is_decimal_allowed: true,
      ...bounds,
    },
    "modal",
  );
}

describe("number input bounds", () => {
  it("preserves Slack string bounds and tolerated finite numeric bounds", () => {
    const stringBounds = renderNumberInput({ min_value: "-10.25", max_value: "100" });
    const numericBounds = renderNumberInput({ min_value: -5, max_value: 12.5 });

    expect(stringBounds.html).toContain('min="-10.25"');
    expect(stringBounds.html).toContain('max="100"');
    expect(stringBounds.warnings).toEqual([]);
    expect(numericBounds.html).toContain('min="-5"');
    expect(numericBounds.html).toContain('max="12.5"');
    expect(numericBounds.warnings).toEqual([]);
  });

  it("uses decimal step only when is_decimal_allowed is boolean true", () => {
    const decimal = renderNumberInput({ is_decimal_allowed: true });
    const integer = renderNumberInput({ is_decimal_allowed: false });

    expect(decimal.html).toContain('step="any"');
    expect(integer.html).toContain('step="1"');
    expect(decimal.warnings).toEqual([]);
    expect(integer.warnings).toEqual([]);
  });

  it("uses integer step when is_decimal_allowed is omitted", () => {
    const omitted = renderInputElement(
      {
        type: "number_input",
        action_id: "amount",
        initial_value: "7",
      },
      "modal",
    );
    const explicitUndefined = renderNumberInput({ is_decimal_allowed: undefined });

    expect(omitted.html).toContain('step="1"');
    expect(omitted.html).not.toContain('step="any"');
    expect(explicitUndefined.html).toContain('step="1"');
    expect(explicitUndefined.html).not.toContain('step="any"');
    expect(omitted.warnings).toEqual([]);
    expect(explicitUndefined.warnings).toEqual([]);
  });

  it.each([
    ["the string false", "false"],
    ["the string true", "true"],
    ["1", 1],
    ["0", 0],
    ["null", null],
    ["an object", { nested: true }],
  ])("treats %s is_decimal_allowed as integer step without warning", (_name, value) => {
    const { html, warnings } = renderNumberInput({ is_decimal_allowed: value });

    expect(html).toContain('step="1"');
    expect(html).not.toContain('step="any"');
    expect(html).toContain('type="number"');
    expect(html).toContain('value="7"');
    expect(warnings).toEqual([]);
  });

  it.each([
    ["true", true],
    ["false", false],
    ["NaN", Number.NaN],
    ["positive infinity", Number.POSITIVE_INFINITY],
    ["negative infinity", Number.NEGATIVE_INFINITY],
    ["null", null],
    ["an empty array", []],
    ["an array", [1, 2]],
    ["an object", { nested: true }],
  ])("omits %s bounds without warning or disturbing unrelated fields", (_name, value) => {
    const { html, warnings } = renderNumberInput({ min_value: value, max_value: value });

    expect(html).not.toMatch(/\s(?:min|max)=/);
    expect(html).toContain('value="7"');
    expect(html).toContain('step="any"');
    expect(html).toContain('type="number"');
    expect(warnings).toEqual([]);
  });
});
