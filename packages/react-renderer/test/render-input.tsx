import { renderToString } from "react-dom/server";
import { vi } from "vitest";

import { BlockKit, type BlockKitSurface } from "../src/index.js";

interface CapturedInputRender {
  readonly html: string;
  readonly warnings: readonly (readonly unknown[])[];
}

export function renderInputElement(
  element: Readonly<Record<string, unknown>>,
  surface: BlockKitSurface = "message",
): CapturedInputRender {
  const warnings: unknown[][] = [];
  // React reports malformed DOM property values through this process boundary.
  // oxlint-disable-next-line no-console
  const consoleError = vi.spyOn(console, "error").mockImplementation((...arguments_: unknown[]) => {
    warnings.push(arguments_);
  });

  try {
    const html = renderToString(
      <BlockKit
        data={{
          blocks: [
            {
              type: "input",
              label: { type: "plain_text", text: "Value" },
              element,
            },
          ],
        }}
        surface={surface}
      />,
    );
    return { html, warnings };
  } finally {
    consoleError.mockRestore();
  }
}
