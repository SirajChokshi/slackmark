"use client";

import { BlockKit } from "react-blockkit";
import { useEffect, useState, type CSSProperties, type ReactElement } from "react";
import { VISUAL_FIXTURES } from "../visual-fixtures.js";

export function VisualHarness(): ReactElement {
  // Ready flips in an effect so screenshots wait for hydration: child effects
  // (the datetimepicker's viewer-zone swap) run before this one, and their
  // state lands in the same commit as the ready flag.
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      await document.fonts.ready;
      if (cancelled) {
        return;
      }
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
      if (cancelled) {
        return;
      }
      for (const wrapper of document.querySelectorAll<HTMLElement>(".visual-fixture")) {
        wrapper.style.height = `${Math.ceil(wrapper.getBoundingClientRect().height)}px`;
      }
      setReady(true);
    })();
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
          <BlockKit data={fixture.data} surface={fixture.surface} theme={fixture.theme} />
        </section>
      ))}
    </div>
  );
}
