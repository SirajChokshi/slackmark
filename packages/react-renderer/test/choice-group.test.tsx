import { fireEvent, render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { BlockKit } from "../src/index.js";

function radios(container: HTMLElement): HTMLInputElement[] {
  return Array.from(container.querySelectorAll<HTMLInputElement>('input[type="radio"]'));
}

const option = (label: string, value: string) => ({
  text: { type: "plain_text" as const, text: label },
  value,
});

describe("ChoiceGroup radio grouping", () => {
  it("groups radios without an action_id (mutually exclusive selection)", () => {
    // action_id is optional per @slack/types; radios must still form one group.
    const { container } = render(
      <BlockKit
        data={{
          blocks: [
            {
              type: "actions",
              elements: [
                {
                  type: "radio_buttons",
                  options: [option("One", "one"), option("Two", "two")],
                },
              ],
            },
          ],
        }}
      />,
    );
    const inputs = radios(container);
    expect(inputs).toHaveLength(2);
    const names = new Set(inputs.map((input) => input.name));
    expect(names.size).toBe(1);
    expect(inputs[0]?.name.length ?? 0).toBeGreaterThan(0);

    fireEvent.click(inputs[0] as HTMLInputElement);
    fireEvent.click(inputs[1] as HTMLInputElement);
    expect(inputs.filter((input) => input.checked)).toHaveLength(1);
  });

  it("keeps two radio groups with the same action_id independent", () => {
    // action_id uniqueness is only required within a block; two blocks may
    // legally reuse one. Groups must not cross-deselect each other.
    const radioBlock = (blockId: string) => ({
      type: "actions" as const,
      block_id: blockId,
      elements: [
        {
          type: "radio_buttons" as const,
          action_id: "shared-action",
          options: [option("A", "a"), option("B", "b")],
        },
      ],
    });
    const { container } = render(
      <BlockKit data={{ blocks: [radioBlock("first"), radioBlock("second")] }} />,
    );
    const inputs = radios(container);
    expect(inputs).toHaveLength(4);

    fireEvent.click(inputs[0] as HTMLInputElement);
    fireEvent.click(inputs[2] as HTMLInputElement);
    expect(inputs.filter((input) => input.checked)).toHaveLength(2);
    expect(inputs[0]?.checked).toBe(true);
    expect(inputs[2]?.checked).toBe(true);
  });

  it("still reports the action_id when radios change", () => {
    const actions: Array<{ actionId: string; value?: string | undefined }> = [];
    const { container } = render(
      <BlockKit
        data={{
          blocks: [
            {
              type: "actions",
              elements: [
                {
                  type: "radio_buttons",
                  action_id: "pick-one",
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
    const inputs = radios(container);
    fireEvent.click(inputs[1] as HTMLInputElement);
    expect(actions).toEqual([{ actionId: "pick-one", type: "radio_buttons", value: "two" }]);
  });
});
