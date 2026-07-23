"use client";

import { ArrowDown01Icon, Tick02Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { Select as BaseSelect } from "@base-ui/react/select";
import type { ReactElement } from "react";

export interface SelectOption {
  readonly label: string;
  readonly value: string;
}

export interface SelectProps {
  readonly ariaLabel: string;
  readonly onValueChange: (value: string) => void;
  readonly options: readonly SelectOption[];
  readonly placeholder?: string;
  readonly value: string;
}

export function Select({
  ariaLabel,
  onValueChange,
  options,
  placeholder = "Select…",
  value,
}: SelectProps): ReactElement {
  return (
    <BaseSelect.Root
      items={options}
      onValueChange={(next) => {
        if (typeof next === "string") {
          onValueChange(next);
        }
      }}
      value={value}
    >
      <BaseSelect.Trigger
        aria-label={ariaLabel}
        className="inline-flex max-w-[280px] cursor-pointer items-center gap-1.5 rounded-md px-1.5 py-1 -mx-1.5 text-[13px] font-extrabold text-ink select-none hover:bg-[#f4f4f5] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color-mix(in_srgb,var(--color-slack-blue)_70%,white)] data-popup-open:bg-[#f4f4f5]"
      >
        <BaseSelect.Value
          className="min-w-0 truncate data-placeholder:text-muted"
          placeholder={placeholder}
        />
        <BaseSelect.Icon className="inline-flex shrink-0 text-muted data-popup-open:text-ink">
          <HugeiconsIcon color="currentColor" icon={ArrowDown01Icon} size={14} strokeWidth={2} />
        </BaseSelect.Icon>
      </BaseSelect.Trigger>

      <BaseSelect.Portal>
        <BaseSelect.Positioner
          align="start"
          alignItemWithTrigger={false}
          className="z-[100] outline-none select-none"
          collisionPadding={12}
          side="bottom"
          sideOffset={6}
        >
          <BaseSelect.Popup className="min-w-[max(var(--anchor-width),220px)] origin-[var(--transform-origin)] overflow-hidden rounded-xl border border-line bg-white py-1 text-ink shadow-[0_10px_28px_rgba(29,28,29,0.12)] outline-none transition-[transform,opacity] duration-100 data-ending-style:scale-[0.98] data-ending-style:opacity-0 data-starting-style:scale-[0.98] data-starting-style:opacity-0">
            <BaseSelect.List className="max-h-[min(320px,var(--available-height))] overflow-y-auto">
              {options.map((option) => (
                <BaseSelect.Item
                  className="grid cursor-default grid-cols-[14px_1fr] items-center gap-2.5 px-3 py-2 text-[13px] outline-none select-none data-highlighted:bg-[#f4f4f5] data-highlighted:text-ink"
                  key={option.value}
                  value={option.value}
                >
                  <BaseSelect.ItemIndicator className="col-start-1 text-ink">
                    <HugeiconsIcon
                      color="currentColor"
                      icon={Tick02Icon}
                      size={12}
                      strokeWidth={2}
                    />
                  </BaseSelect.ItemIndicator>
                  <BaseSelect.ItemText className="col-start-2 font-medium">
                    {option.label}
                  </BaseSelect.ItemText>
                </BaseSelect.Item>
              ))}
            </BaseSelect.List>
          </BaseSelect.Popup>
        </BaseSelect.Positioner>
      </BaseSelect.Portal>
    </BaseSelect.Root>
  );
}
