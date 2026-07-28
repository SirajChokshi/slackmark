import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { BlockKit } from "../src/index.js";

function renderNumberInput(bounds: Readonly<Record<string, unknown>>): string {
  return renderToString(
    <BlockKit
      data={[
        {
          type: "input",
          label: { type: "plain_text", text: "Amount" },
          element: {
            type: "number_input",
            action_id: "amount",
            initial_value: "7",
            is_decimal_allowed: true,
            ...bounds,
          },
        },
      ]}
      surface="modal"
    />,
  );
}

describe("number input bounds", () => {
  it("preserves Slack string bounds and tolerated finite numeric bounds", () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});

    const stringBounds = renderNumberInput({ min_value: "-10.25", max_value: "100" });
    const numericBounds = renderNumberInput({ min_value: -5, max_value: 12.5 });

    expect(stringBounds).toContain('min="-10.25"');
    expect(stringBounds).toContain('max="100"');
    expect(numericBounds).toContain('min="-5"');
    expect(numericBounds).toContain('max="12.5"');
    expect(consoleError).not.toHaveBeenCalled();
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
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});

    const markup = renderNumberInput({ min_value: value, max_value: value });

    expect(markup).not.toMatch(/\s(?:min|max)=/);
    expect(markup).toContain('value="7"');
    expect(markup).toContain('step="any"');
    expect(markup).toContain('type="number"');
    expect(consoleError).not.toHaveBeenCalled();
  });
});
