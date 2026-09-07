import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BlockKit } from "../src/index.js";

afterEach(() => {
  vi.useRealTimers();
});

describe("tooltips", () => {
  it("shows a context action's label after the hover delay", () => {
    vi.useFakeTimers();
    render(
      <BlockKit
        data={{
          blocks: [
            {
              type: "context_actions",
              elements: [
                {
                  type: "feedback_buttons",
                  action_id: "feedback",
                  positive_button: { text: { type: "plain_text", text: "Helpful" }, value: "up" },
                  negative_button: {
                    text: { type: "plain_text", text: "Not helpful" },
                    value: "down",
                  },
                },
                {
                  type: "icon_button",
                  action_id: "trash",
                  icon: "trash",
                  text: { type: "plain_text", text: "Delete" },
                },
              ],
            },
          ],
        }}
      />,
    );
    const host = screen.getByRole("button", { name: "Delete" }).parentElement as HTMLElement;
    fireEvent.mouseEnter(host);
    expect(screen.queryByRole("tooltip")).toBeNull();
    act(() => {
      vi.advanceTimersByTime(150);
    });
    expect(screen.getByRole("tooltip").textContent).toBe("Delete");
    fireEvent.mouseLeave(host);
    expect(screen.queryByRole("tooltip")).toBeNull();
    fireEvent.mouseEnter(
      screen.getByRole("button", { name: "Helpful" }).parentElement as HTMLElement,
    );
    act(() => {
      vi.advanceTimersByTime(150);
    });
    expect(screen.getByRole("tooltip").textContent).toBe("Helpful");
  });
});
