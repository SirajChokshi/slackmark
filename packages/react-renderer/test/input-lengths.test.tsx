import { describe, expect, it } from "vitest";

import { renderInputElement } from "./render-input.js";

describe("text input length attributes", () => {
  it("preserves finite plain-text input lengths without React warnings", () => {
    for (const multiline of [false, true]) {
      const { html, warnings } = renderInputElement({
        type: "plain_text_input",
        action_id: "length",
        multiline,
        min_length: 1,
        max_length: 3000,
      });

      expect(html).toContain(multiline ? "<textarea" : '<input class="');
      expect(html).toContain('minLength="1"');
      expect(html).toContain('maxLength="3000"');
      expect(warnings).toEqual([]);
    }
  });

  it("omits malformed plain-text input lengths without hiding the control or warning", () => {
    const malformedLengths: readonly unknown[] = [
      true,
      false,
      "5",
      "many",
      Number.NaN,
      Number.POSITIVE_INFINITY,
      Number.NEGATIVE_INFINITY,
      null,
      [5],
      { nested: true },
    ];

    for (const malformedLength of malformedLengths) {
      const { html, warnings } = renderInputElement({
        type: "plain_text_input",
        action_id: "length",
        initial_date: [true],
        min_length: malformedLength,
        max_length: malformedLength,
      });

      expect(html).toContain('type="text"');
      expect(html).not.toContain("minLength=");
      expect(html).not.toContain("maxLength=");
      expect(warnings).toEqual([]);
    }
  });
});
