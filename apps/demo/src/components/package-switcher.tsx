"use client";

import { ArrowDown01Icon, Tick02Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { Menu } from "@base-ui/react/menu";
import type { ReactElement } from "react";
import { SITE_PACKAGES, type SitePackageId } from "../lib/site-packages.js";

export interface PackageSwitcherProps {
  readonly packageId: SitePackageId;
}

export function PackageSwitcher({ packageId }: PackageSwitcherProps): ReactElement {
  const current = SITE_PACKAGES.find((pkg) => pkg.id === packageId) ?? SITE_PACKAGES[0]!;

  return (
    <Menu.Root>
      <Menu.Trigger
        aria-label="Switch package"
        className="inline-flex max-w-full cursor-pointer items-center gap-1.5 rounded-md px-1.5 py-1 -mx-1.5 font-display text-[17px] font-[650] tracking-tight text-ink select-none hover:bg-[#f4f4f5] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color-mix(in_srgb,var(--color-slack-blue)_70%,white)] data-popup-open:bg-[#f4f4f5]"
      >
        <span className="truncate">{current.label}</span>
        <HugeiconsIcon
          aria-hidden="true"
          className="shrink-0 text-muted"
          color="currentColor"
          icon={ArrowDown01Icon}
          size={14}
          strokeWidth={2}
        />
      </Menu.Trigger>

      <Menu.Portal>
        <Menu.Positioner
          align="start"
          className="z-[100] outline-none select-none"
          collisionPadding={12}
          side="bottom"
          sideOffset={6}
        >
          <Menu.Popup className="min-w-[240px] origin-[var(--transform-origin)] overflow-hidden rounded-xl border border-line bg-white py-1 text-ink shadow-[0_10px_28px_rgba(29,28,29,0.12)] outline-none transition-[transform,opacity] duration-100 data-ending-style:scale-[0.98] data-ending-style:opacity-0 data-starting-style:scale-[0.98] data-starting-style:opacity-0">
            {SITE_PACKAGES.map((pkg) => {
              const active = pkg.id === packageId;
              return (
                <Menu.LinkItem
                  className="grid cursor-pointer grid-cols-[14px_1fr_auto] items-center gap-2.5 px-3 py-2.5 outline-none select-none data-highlighted:bg-[#f4f4f5]"
                  closeOnClick
                  href={pkg.href}
                  key={pkg.id}
                >
                  <span className="col-start-1 text-ink">
                    {active ? (
                      <HugeiconsIcon
                        aria-hidden="true"
                        color="currentColor"
                        icon={Tick02Icon}
                        size={12}
                        strokeWidth={2}
                      />
                    ) : null}
                  </span>
                  <span className="col-start-2 font-display text-[15px] font-[650] tracking-tight text-ink">
                    {pkg.label}
                  </span>
                  <span className="col-start-3 font-mono text-[12px] text-[#b0afb4]">
                    {pkg.version}
                  </span>
                </Menu.LinkItem>
              );
            })}
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}
