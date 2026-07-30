import { act } from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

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

  it("hydrates Markdown links containing Slack link entities without nested anchors", async () => {
    const text = "[<https://inner.example|inner>](https://outer.example)";
    const element = <BlockKit data={[{ type: "markdown", text }]} />;
    const container = document.createElement("div");
    const consoleErrors: unknown[][] = [];
    const recoverableErrors: unknown[] = [];
    Reflect.set(globalThis, "IS_REACT_ACT_ENVIRONMENT", true);
    // React reports invalid nesting and hydration repairs through this process boundary.
    // oxlint-disable-next-line no-console
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation((...arguments_: unknown[]) => {
        consoleErrors.push(arguments_);
      });

    const serverHtml = renderToString(element);
    container.innerHTML = serverHtml;
    const root = hydrateRoot(container, element, {
      onRecoverableError(error) {
        recoverableErrors.push(error);
      },
    });
    await act(async () => {});
    const links = container.querySelectorAll("a");
    await act(async () => {
      root.unmount();
    });
    consoleError.mockRestore();
    Reflect.deleteProperty(globalThis, "IS_REACT_ACT_ENVIRONMENT");

    expect(serverHtml.match(/<a\b/g)).toHaveLength(1);
    expect(links).toHaveLength(1);
    expect(links[0]?.getAttribute("href")).toBe("https://outer.example");
    expect(links[0]?.textContent).toBe("inner");
    expect(recoverableErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });
});
