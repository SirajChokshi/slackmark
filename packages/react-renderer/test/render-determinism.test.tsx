import { act } from "react";
import { createRoot, hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { BlockKit, type BlockKitInput } from "../src/index.js";
import { mulberry32 } from "./mulberry32.js";

const TIME_ZONES = ["UTC", "Pacific/Honolulu", "Pacific/Kiritimati"] as const;
const SEEDS = Array.from({ length: 32 }, (_, index) => 0x8b10_0000 + index);
const FIXED_TIMESTAMPS = [0, 1_392_734_382, 1_700_000_000, 1_774_915_200] as const;

function pick<T>(random: () => number, values: readonly T[]): T {
  return values[Math.floor(random() * values.length)] as T;
}

function generatedBlock(
  random: () => number,
  seed: number,
  index: number,
): Readonly<Record<string, unknown>> {
  const blockId = `block-${String(seed)}-${String(index)}`;
  const label = { type: "plain_text", text: `Label ${String(seed)}-${String(index)}` };
  switch (Math.floor(random() * 9)) {
    case 0:
      return { type: "divider", block_id: blockId };
    case 1:
      return { type: "header", block_id: blockId, text: label };
    case 2:
      return {
        type: "section",
        block_id: blockId,
        text: { type: "mrkdwn", text: `*seed* ${String(seed)} <@U${String(index)}>` },
      };
    case 3:
      return {
        type: "markdown",
        block_id: blockId,
        text: `- [${index % 2 === 0 ? "x" : " "}] seed ${String(seed)}\n\n| a | b |\n| - | - |\n| ${String(index)} | :wave: |`,
      };
    case 4:
      return {
        type: "input",
        block_id: blockId,
        label,
        element: {
          type: "datetimepicker",
          action_id: `datetime-${String(index)}`,
          initial_date_time: pick(random, FIXED_TIMESTAMPS),
        },
      };
    case 5:
      return {
        type: "input",
        block_id: blockId,
        label,
        element: {
          type: "datepicker",
          action_id: `date-${String(index)}`,
          initial_date: `202${String(index % 10)}-0${String((index % 9) + 1)}-1${String(index % 10)}`,
        },
      };
    case 6:
      return {
        type: "actions",
        block_id: blockId,
        elements: [
          {
            type: "radio_buttons",
            action_id: `radio-${String(index)}`,
            options: [
              { text: { type: "plain_text", text: "Alpha" }, value: `alpha-${String(index)}` },
              { text: { type: "plain_text", text: "Beta" }, value: `beta-${String(index)}` },
            ],
          },
          {
            type: `future_action_${String(seed % 5)}`,
            action_id: `future-${String(index)}`,
            label: `Future action ${String(index)}`,
          },
        ],
      };
    case 7:
      return {
        type: "rich_text",
        block_id: blockId,
        elements: [
          {
            type: "rich_text_section",
            elements: [
              { type: "text", text: `At ${String(index)}: ` },
              {
                type: "date",
                timestamp: pick(random, FIXED_TIMESTAMPS),
                format: "{date_long_full} {time}",
              },
            ],
          },
        ],
      };
    default:
      return {
        type: `future_block_${String(seed % 7)}`,
        block_id: blockId,
        text: `Future block ${String(index)}`,
      };
  }
}

function generatedPayload(seed: number): { readonly blocks: readonly unknown[] } {
  const random = mulberry32(seed);
  const blockCount = 3 + Math.floor(random() * 5);
  return {
    blocks: Array.from({ length: blockCount }, (_, index) => generatedBlock(random, seed, index)),
  };
}

function environmentVariables(): object {
  const processValue: unknown = Reflect.get(globalThis, "process");
  if (typeof processValue !== "object" || processValue === null) {
    throw new Error("Expected a process object in the Vitest runtime");
  }
  const environment: unknown = Reflect.get(processValue, "env");
  if (typeof environment !== "object" || environment === null) {
    throw new Error("Expected process.env in the Vitest runtime");
  }
  return environment;
}

function renderInTimeZone(data: BlockKitInput, timeZone: string): string {
  const environment = environmentVariables();
  const previousTimeZone: unknown = Reflect.get(environment, "TZ");
  Reflect.set(environment, "TZ", timeZone);
  try {
    return renderToString(<BlockKit data={data} />);
  } finally {
    if (previousTimeZone === undefined) {
      Reflect.deleteProperty(environment, "TZ");
    } else {
      Reflect.set(environment, "TZ", previousTimeZone);
    }
  }
}

function canonicalMarkup(html: string): string {
  const container = document.createElement("div");
  container.innerHTML = html;
  for (const input of container.querySelectorAll("[data-element-type] input[name]")) {
    input.removeAttribute("name");
  }
  return container.innerHTML.replaceAll("<!-- -->", "");
}

describe("render determinism", () => {
  it("keeps date input markup independent of clock, locale, and time zone", () => {
    const data = [
      {
        type: "input",
        block_id: "date",
        label: { type: "plain_text", text: "Date" },
        element: {
          type: "datepicker",
          action_id: "date",
          initial_date: "2026-01-01",
        },
      },
      {
        type: "input",
        block_id: "datetime",
        label: { type: "plain_text", text: "Date and time" },
        element: {
          type: "datetimepicker",
          action_id: "datetime",
          initial_date_time: 1_767_310_200,
        },
      },
    ] as const;
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T23:30:00.000Z"));
    const localeDate = vi.spyOn(Date.prototype, "toLocaleDateString").mockReturnValue("locale-a");
    const localeTime = vi.spyOn(Date.prototype, "toLocaleTimeString").mockReturnValue("locale-a");
    const localeDateTime = vi.spyOn(Date.prototype, "toLocaleString").mockReturnValue("locale-a");

    try {
      const first = renderInTimeZone(data, "UTC");
      localeDate.mockReturnValue("locale-b");
      localeTime.mockReturnValue("locale-b");
      localeDateTime.mockReturnValue("locale-b");
      vi.setSystemTime(new Date("2026-01-02T23:30:00.000Z"));
      const second = renderInTimeZone(data, "Pacific/Kiritimati");

      expect(second).toBe(first);
      expect(first).toContain("01/01/2026");
      expect(first).toContain('value="2026-01-01T23:30"');
      expect(first).not.toContain("Today");
    } finally {
      localeDate.mockRestore();
      localeTime.mockRestore();
      localeDateTime.mockRestore();
      vi.useRealTimers();
    }
  });

  it.each(SEEDS)(
    "matches SSR, hydration, concurrent roots, and repeated renders (seed %i)",
    async (seed) => {
      const data = generatedPayload(seed);
      const consoleCalls: unknown[][] = [];
      const recoverableErrors: unknown[] = [];
      // React reports key, DOM, and hydration warnings through these process boundaries.
      // oxlint-disable-next-line no-console
      const consoleError = vi.spyOn(console, "error").mockImplementation((...arguments_) => {
        consoleCalls.push(arguments_);
      });
      // oxlint-disable-next-line no-console
      const consoleWarn = vi.spyOn(console, "warn").mockImplementation((...arguments_) => {
        consoleCalls.push(arguments_);
      });

      try {
        const serverHtml = renderInTimeZone(data, TIME_ZONES[0]);
        expect(renderInTimeZone(data, TIME_ZONES[1])).toBe(serverHtml);
        expect(renderInTimeZone(data, TIME_ZONES[2])).toBe(serverHtml);
        expect(renderInTimeZone(structuredClone(data), TIME_ZONES[0])).toBe(serverHtml);

        const hydrationContainer = document.createElement("div");
        hydrationContainer.innerHTML = serverHtml;
        const hydrationRoot = hydrateRoot(hydrationContainer, <BlockKit data={data} />, {
          onRecoverableError(error) {
            recoverableErrors.push(error);
          },
        });
        await act(async () => {});
        expect(canonicalMarkup(hydrationContainer.innerHTML)).toBe(canonicalMarkup(serverHtml));
        await act(async () => {
          hydrationRoot.unmount();
        });

        const concurrentContainer = document.createElement("div");
        const concurrentRoot = createRoot(concurrentContainer);
        await act(async () => {
          concurrentRoot.render(<BlockKit data={data} />);
        });
        const firstClientHtml = concurrentContainer.innerHTML;
        expect(canonicalMarkup(firstClientHtml)).toBe(canonicalMarkup(serverHtml));

        await act(async () => {
          concurrentRoot.render(<BlockKit data={structuredClone(data)} />);
        });
        expect(concurrentContainer.innerHTML).toBe(firstClientHtml);
        await act(async () => {
          concurrentRoot.unmount();
        });
      } finally {
        consoleError.mockRestore();
        consoleWarn.mockRestore();
      }

      expect(recoverableErrors).toEqual([]);
      expect(consoleCalls).toEqual([]);
    },
  );

  it("preserves keyed block instances when a concurrent root reorders them", async () => {
    const first = {
      type: "input",
      block_id: "first",
      label: { type: "plain_text", text: "First" },
      element: {
        type: "plain_text_input",
        action_id: "first-value",
        initial_value: "initial first",
      },
    } as const;
    const second = {
      type: "input",
      block_id: "second",
      label: { type: "plain_text", text: "Second" },
      element: {
        type: "plain_text_input",
        action_id: "second-value",
        initial_value: "initial second",
      },
    } as const;
    const container = document.createElement("div");
    const root = createRoot(container);

    await act(async () => {
      root.render(<BlockKit data={[first, second]} />);
    });
    const firstInput = container.querySelector<HTMLInputElement>('[data-block-id="first"] input');
    expect(firstInput).toBeTruthy();
    if (firstInput !== null) {
      firstInput.value = "edited first";
    }

    await act(async () => {
      root.render(<BlockKit data={[second, first]} />);
    });
    const reorderedFirstInput = container.querySelector<HTMLInputElement>(
      '[data-block-id="first"] input',
    );

    expect(reorderedFirstInput).toBe(firstInput);
    expect(reorderedFirstInput?.value).toBe("edited first");

    await act(async () => {
      root.unmount();
    });
  });
});
