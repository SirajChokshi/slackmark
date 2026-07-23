"use client";

import { BracesIcon, ViewIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { Toggle } from "@base-ui/react/toggle";
import { ToggleGroup } from "@base-ui/react/toggle-group";
import type { ReactElement } from "react";

export type ViewToggleValue = "preview" | "json";

export interface ViewToggleProps {
  readonly onValueChange: (value: ViewToggleValue) => void;
  readonly value: ViewToggleValue;
}

const toggleClass =
  "inline-flex size-7 cursor-pointer items-center justify-center rounded-md border-0 bg-transparent text-muted select-none hover:not-data-disabled:text-ink data-pressed:bg-white data-pressed:text-ink data-pressed:shadow-[0_1px_2px_rgba(29,28,29,0.08)] focus-visible:relative focus-visible:z-1 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[color-mix(in_srgb,var(--color-slack-blue)_70%,white)]";

export function ViewToggle({ onValueChange, value }: ViewToggleProps): ReactElement {
  return (
    <ToggleGroup
      aria-label="Output view"
      className="inline-flex items-center rounded-lg border border-[#c8c7cc] bg-[#f4f4f5] p-0.5"
      onValueChange={(next) => {
        const selected = next[0];
        if (selected === "preview" || selected === "json") {
          onValueChange(selected);
        }
      }}
      value={[value]}
    >
      <Toggle aria-label="Rendered preview" className={toggleClass} value="preview">
        <HugeiconsIcon color="currentColor" icon={ViewIcon} size={14} strokeWidth={1.75} />
      </Toggle>
      <Toggle aria-label="Block Kit JSON" className={toggleClass} value="json">
        <HugeiconsIcon color="currentColor" icon={BracesIcon} size={14} strokeWidth={1.75} />
      </Toggle>
    </ToggleGroup>
  );
}
