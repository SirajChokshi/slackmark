import { act } from "react";
import { hydrateRoot, type Root } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { BlockKit } from "../src/index.js";
import { mulberry32 } from "./mulberry32.js";

const CONTAINER_TYPES = [
  "rich_text_section",
  "rich_text_list",
  "rich_text_quote",
  "rich_text_preformatted",
] as const;

type ContainerType = (typeof CONTAINER_TYPES)[number];

const CONTAINER_SELECTORS = {
  rich_text_list: "ol, ul",
  rich_text_preformatted: "pre",
  rich_text_quote: "blockquote",
  rich_text_section: "[data-rich-text-section]",
} as const satisfies Readonly<Record<ContainerType, string>>;

const MALFORMED_INLINES: readonly Readonly<Record<string, unknown>>[] = [
  { type: "link", url: "https://example.test", text: { nested: true } },
  { type: "emoji", name: "wave", unicode: { nested: true } },
  {
    type: "date",
    timestamp: 1_700_000_000,
    format: "{ago}",
    fallback: { nested: true },
  },
  { type: "citation", index: { nested: true } },
  { type: "file", id: { nested: true }, text: { nested: true } },
];

const MALFORMED_NESTED_VALUES: readonly unknown[] = [
  null,
  true,
  "not an element array",
  { nested: true },
];

function containerWithInlines(
  type: ContainerType,
  elements: readonly unknown[],
): Readonly<Record<string, unknown>> {
  if (type === "rich_text_list") {
    return {
      type,
      style: "bullet",
      elements: [{ type: "rich_text_section", elements }],
    };
  }
  if (type === "rich_text_preformatted") {
    return { type, language: "text", elements };
  }
  return { type, elements };
}

function malformedContainer(
  type: ContainerType,
  nestedValue: unknown,
): Readonly<Record<string, unknown>> {
  if (type === "rich_text_list") {
    return {
      type,
      style: "ordered",
      elements: [{ type: "rich_text_section", elements: nestedValue }],
    };
  }
  return { type, elements: nestedValue };
}

interface FuzzCase {
  readonly data: { readonly blocks: readonly unknown[] };
  readonly futureText: string;
  readonly futureType: string;
  readonly malformedInlineType: string;
  readonly type: ContainerType;
}

function fuzzCase(seed: number): FuzzCase {
  const random = mulberry32(seed * 0x9e3779b1);
  const type = CONTAINER_TYPES[seed % CONTAINER_TYPES.length] ?? "rich_text_section";
  const malformedInline =
    MALFORMED_INLINES[Math.floor(random() * MALFORMED_INLINES.length)] ?? MALFORMED_INLINES[0]!;
  const nestedValue =
    MALFORMED_NESTED_VALUES[Math.floor(random() * MALFORMED_NESTED_VALUES.length)];
  const futureType = `future_inline_${String(seed)}`;
  const futureText = `Future inline ${String(seed)}`;
  const elements = [
    { type: "text", text: `Known ${String(seed)}` },
    { type: futureType, text: futureText, payload: { nested: true } },
    malformedInline,
  ];

  return {
    data: {
      blocks: [
        {
          type: "rich_text",
          elements: [containerWithInlines(type, elements), malformedContainer(type, nestedValue)],
        },
      ],
    },
    futureText,
    futureType,
    malformedInlineType: String(malformedInline["type"]),
    type,
  };
}

describe("rich-text fuzz rendering", () => {
  it("totally renders and hydrates malformed nested payloads with inert fallbacks", async () => {
    const warnings: { readonly arguments: readonly unknown[]; readonly seed: number }[] = [];
    const errors: { readonly arguments: readonly unknown[]; readonly seed: number }[] = [];
    const failures: string[] = [];
    let activeSeed = -1;
    // oxlint-disable-next-line no-console
    const consoleError = vi.spyOn(console, "error").mockImplementation((...arguments_) => {
      errors.push({ arguments: arguments_, seed: activeSeed });
    });
    // oxlint-disable-next-line no-console
    const consoleWarn = vi.spyOn(console, "warn").mockImplementation((...arguments_) => {
      warnings.push({ arguments: arguments_, seed: activeSeed });
    });

    try {
      for (let seed = 0; seed < 64; seed += 1) {
        activeSeed = seed;
        const generated = fuzzCase(seed);
        const element = <BlockKit data={generated.data} />;
        const container = document.createElement("div");
        const recoverableErrors: unknown[] = [];
        let root: Root | undefined;

        try {
          const serverHtml = renderToString(element);
          if (serverHtml.includes("[object Object]")) {
            failures.push(`seed ${String(seed)} stringified an object`);
          }
          container.innerHTML = serverHtml;
          const parsedServerHtml = container.innerHTML;
          root = hydrateRoot(container, element, {
            onRecoverableError(error) {
              recoverableErrors.push(error);
            },
          });
          await act(async () => {});

          if (recoverableErrors.length > 0) {
            failures.push(`seed ${String(seed)} produced a recoverable hydration error`);
          }
          if (container.innerHTML !== parsedServerHtml) {
            failures.push(`seed ${String(seed)} changed markup during hydration`);
          }
          if (container.querySelector(CONTAINER_SELECTORS[generated.type]) === null) {
            failures.push(`seed ${String(seed)} dropped its valid ${generated.type}`);
          }

          const futureFallback = container.querySelector(
            `[data-unhandled-rich-text-element="${generated.futureType}"]`,
          );
          if (futureFallback?.textContent !== generated.futureText) {
            failures.push(`seed ${String(seed)} hid its future inline fallback`);
          }
          const malformedFallback = container.querySelector(
            `[data-unhandled-rich-text-element="${generated.malformedInlineType}"]`,
          );
          if (malformedFallback === null) {
            failures.push(`seed ${String(seed)} hid its malformed inline fallback`);
          }
          const nestedFallback = container.querySelector(
            `[data-unhandled-rich-text-container="${generated.type}"]`,
          );
          if (nestedFallback === null || nestedFallback.textContent?.length === 0) {
            failures.push(`seed ${String(seed)} hid its malformed container fallback`);
          }

          for (const fallback of container.querySelectorAll(
            "[data-unhandled-rich-text-element], [data-unhandled-rich-text-container]",
          )) {
            if (fallback.querySelector("a, button, input, select, textarea") !== null) {
              failures.push(`seed ${String(seed)} rendered an interactive fallback`);
            }
          }
        } catch (error) {
          failures.push(`seed ${String(seed)} threw: ${String(error).slice(0, 120)}`);
        } finally {
          if (root !== undefined) {
            await act(async () => {
              root?.unmount();
            });
          }
        }
      }
    } finally {
      consoleWarn.mockRestore();
      consoleError.mockRestore();
    }

    expect(failures).toEqual([]);
    expect(errors).toEqual([]);
    expect(warnings).toEqual([]);
  });
});
