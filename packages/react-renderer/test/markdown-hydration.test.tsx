import { act } from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { BlockKit } from "../src/index.js";

describe("Markdown hydration", () => {
  it("hydrates tasks, protected Slack syntax, and ragged tables without recovery", async () => {
    const text = [
      "1. [x] Done",
      "",
      "&lt;@U123&gt; &#58;wave&#58;",
      "",
      "| left | right |",
      "| :--- | ---: |",
      "| short |",
    ].join("\n");
    const element = <BlockKit data={[{ type: "markdown", text }]} />;
    const container = document.createElement("div");
    container.innerHTML = renderToString(element);
    const recoverableErrors: unknown[] = [];

    const root = hydrateRoot(container, element, {
      onRecoverableError(error) {
        recoverableErrors.push(error);
      },
    });
    await act(async () => {});

    expect(recoverableErrors).toEqual([]);
    expect(container.querySelector('input[type="checkbox"]')).toBeTruthy();
    expect(container.querySelectorAll("tbody td")).toHaveLength(2);
    expect(container.textContent).toContain("<@U123> :wave:");

    await act(async () => {
      root.unmount();
    });
  });
});
