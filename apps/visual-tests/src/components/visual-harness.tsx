"use client";

import { BlockKit } from "react-blockkit";
import { useEffect, useState, type CSSProperties, type ReactElement } from "react";
import {
  HARNESS_IMAGE_ORIGIN,
  HARNESS_IMAGE_SIZES,
  HARNESS_RESOLVERS,
  VISUAL_FIXTURES,
} from "../visual-fixtures.js";

const resolvers = {
  ...HARNESS_RESOLVERS,
  imageSize: (url: string): number | undefined =>
    url.startsWith(HARNESS_IMAGE_ORIGIN)
      ? HARNESS_IMAGE_SIZES[url.slice(HARNESS_IMAGE_ORIGIN.length)]
      : undefined,
};

async function waitForDocumentImages(): Promise<void> {
  await Promise.all(
    Array.from(document.images, (image) => {
      if (image.complete) {
        return Promise.resolve();
      }
      return new Promise<void>((resolve) => {
        image.addEventListener("load", () => resolve(), { once: true });
        image.addEventListener("error", () => resolve(), { once: true });
      });
    }),
  );
}

export function VisualHarness(): ReactElement {
  // Ready flips in an effect so screenshots wait for hydration: child effects
  // (the datetimepicker's viewer-zone swap) run before this one, and their
  // state lands in the same commit as the ready flag.
  const [ready, setReady] = useState(false);
  useEffect(() => {
    // Slack's fractional line heights (22.5px titles, 16.25px subtitles) give
    // some fixtures fractional heights; rounding each wrapper up keeps every
    // following fixture on an integer page offset like a standalone Builder
    // capture, so element screenshots never blend a row with the canvas.
    // Image blocks size with height:auto, so lock only after imgs have loaded
    // (or failed); otherwise overflow:hidden clips the grown renderer.
    let cancelled = false;
    const settle = async (): Promise<void> => {
      await document.fonts.ready;
      if (cancelled) {
        return;
      }
      await waitForDocumentImages();
      if (cancelled) {
        return;
      }
      for (const wrapper of document.querySelectorAll<HTMLElement>(".visual-fixture")) {
        wrapper.style.height = `${String(Math.ceil(wrapper.getBoundingClientRect().height))}px`;
      }
      setReady(true);
    };
    void settle();
    return () => {
      cancelled = true;
    };
  }, []);
  return (
    <div className="visual-suite" data-visual-ready={ready ? "true" : "false"}>
      {VISUAL_FIXTURES.map((fixture) => (
        <section
          className={`visual-fixture visual-fixture-${fixture.theme}`}
          data-fixture={fixture.id}
          key={fixture.id}
          style={
            fixture.width === undefined
              ? undefined
              : ({ "--fixture-width": `${String(fixture.width)}px` } as CSSProperties)
          }
        >
          <BlockKit
            data={fixture.data}
            resolvers={resolvers}
            surface={fixture.surface}
            theme={fixture.theme}
          />
        </section>
      ))}
    </div>
  );
}
