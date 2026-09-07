import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { BlockKit } from "../src/index.js";

describe("modal action fill", () => {
  it("stretches workflow buttons to the host cell like outline buttons", () => {
    const { unmount: unmountMessage } = render(
      <BlockKit
        data={{
          blocks: [
            {
              type: "actions",
              elements: [
                {
                  type: "button",
                  text: { type: "plain_text", text: "Go" },
                  action_id: "message-button",
                },
              ],
            },
          ],
        }}
      />,
    );
    const messageClassName = screen.getByRole("button", { name: "Go" }).className;
    unmountMessage();

    render(
      <BlockKit
        surface="modal"
        data={{
          blocks: [
            {
              type: "actions",
              elements: [
                {
                  type: "button",
                  text: { type: "plain_text", text: "Go" },
                  action_id: "modal-button",
                },
                {
                  type: "workflow_button",
                  text: { type: "plain_text", text: "Run" },
                  action_id: "modal-workflow",
                  workflow: { trigger: { url: "https://slack.com/shortcuts/1" } },
                },
              ],
            },
          ],
        }}
      />,
    );
    const messageTokens = new Set(
      messageClassName.split(/\s+/).filter((token) => token.length > 0),
    );
    const fillClasses = screen
      .getByRole("button", { name: "Go" })
      .className.split(/\s+/)
      .filter((token) => token.length > 0 && !messageTokens.has(token));
    const workflowClassName = screen.getByRole("button", { name: "Run" }).className;
    expect(fillClasses.length).toBeGreaterThan(0);
    for (const token of fillClasses) {
      expect(workflowClassName.split(/\s+/)).toContain(token);
    }
  });
});
