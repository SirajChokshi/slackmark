"use client";

import { BlockKit } from "gfm-to-slack-react";
import type { CSSProperties, ReactElement } from "react";
import { VISUAL_FIXTURES } from "../visual-fixtures.js";

export function VisualHarness(): ReactElement {
  return (
    <div className="visual-suite" data-visual-ready="true">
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
