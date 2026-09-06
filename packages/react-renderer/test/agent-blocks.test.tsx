import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { BlockKit } from "../src/index.js";

const details = {
  type: "rich_text" as const,
  elements: [
    {
      type: "rich_text_section" as const,
      elements: [{ type: "text" as const, text: "Reviewing enterprise tiers." }],
    },
  ],
};

describe("agent blocks", () => {
  it("collapses a plan by default and expands its tasks, details and sources on open", () => {
    render(
      <BlockKit
        data={{
          blocks: [
            {
              type: "plan",
              title: "Research competitor pricing",
              tasks: [
                {
                  type: "task_card",
                  task_id: "collect",
                  title: "Collect pages",
                  status: "complete",
                },
                {
                  type: "task_card",
                  task_id: "compare",
                  title: "Compare plan limits",
                  status: "in_progress",
                  details,
                  sources: [{ type: "url", url: "https://slack.com", text: "Slack" }],
                },
              ],
            },
          ],
        }}
      />,
    );
    const toggle = screen.getByRole("button", { name: "Research competitor pricing" });
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(toggle.querySelector("svg[data-icon='chevron-right']")).toBeTruthy();
    // Collapsed content stays in the tree, hidden.
    expect(screen.getByText("Compare plan limits").closest("[hidden]")).toBeTruthy();

    fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(toggle.querySelector("svg[data-icon='chevron-down']")).toBeTruthy();
    expect(screen.getByText("Compare plan limits").closest("[hidden]")).toBeNull();

    // Inside a plan, tasks with content are expanded by default (Slack's
    // timeline) and can be collapsed from their own header.
    const task = screen.getByRole("button", { name: "Compare plan limits" });
    expect(task.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByText("Reviewing enterprise tiers.").closest("[hidden]")).toBeNull();
    expect(screen.getByRole("link", { name: "Slack" }).getAttribute("href")).toBe(
      "https://slack.com",
    );
    // A task without content is a plain header, not a button.
    expect(screen.queryByRole("button", { name: "Collect pages" })).toBeNull();
    expect(document.querySelectorAll("[data-plan-task]")).toHaveLength(2);
    expect(document.querySelector("[data-plan-task='complete']")).toBeTruthy();

    fireEvent.click(task);
    expect(task.getAttribute("aria-expanded")).toBe("false");
    expect(screen.getByText("Reviewing enterprise tiers.").closest("[hidden]")).toBeTruthy();
  });

  it("keeps a standalone task card collapsed until its bar is pressed", () => {
    render(
      <BlockKit
        data={{
          blocks: [
            {
              type: "task_card",
              task_id: "search",
              title: "Search the knowledge base",
              status: "complete",
              details,
              sources: [{ type: "url", url: "https://slack.com", text: "Slack" }],
            },
          ],
        }}
      />,
    );
    const bar = screen.getByRole("button", { name: "Search the knowledge base" });
    expect(bar.getAttribute("aria-expanded")).toBe("false");
    expect(bar.querySelector("svg[data-icon='circle-check-filled']")).toBeTruthy();
    expect(screen.getByText("Reviewing enterprise tiers.").closest("[hidden]")).toBeTruthy();
    fireEvent.click(bar);
    expect(screen.getByText("Reviewing enterprise tiers.").closest("[hidden]")).toBeNull();
    expect(screen.getByRole("link", { name: "Slack" })).toBeTruthy();
  });
});
