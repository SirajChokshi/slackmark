"use client";

import { Copy01Icon, GithubIcon, Tick02Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useEffect, useRef, useState, type ReactElement, type ReactNode } from "react";
import { requireSitePackage, type SitePackageId } from "../lib/site-packages.js";
import { PackageSwitcher } from "./package-switcher.js";

export type SiteSection = "docs" | "playground";

export interface SiteShellProps {
  readonly children: ReactNode;
  readonly packageName: SitePackageId;
  readonly section?: SiteSection;
}

function navLinkClass(active: boolean): string {
  return active
    ? "text-[13px] font-semibold text-ink"
    : "text-[13px] font-medium text-muted hover:text-ink";
}

export function SiteShell({
  children,
  packageName,
  section = "playground",
}: SiteShellProps): ReactElement {
  const [copied, setCopied] = useState(false);
  const copiedResetTimerRef = useRef<number | undefined>(undefined);
  const meta = requireSitePackage(packageName);
  const showSplash = section === "playground";

  useEffect(() => {
    return () => {
      if (copiedResetTimerRef.current !== undefined) {
        window.clearTimeout(copiedResetTimerRef.current);
      }
    };
  }, []);

  return (
    <div className="min-h-screen bg-white text-ink">
      <header className="flex items-center justify-between gap-4 border-b border-soft px-5 py-3.5">
        <div className="flex min-w-0 items-center gap-5">
          <PackageSwitcher packageId={packageName} />
          <nav aria-label={`${meta.label} pages`} className="flex items-center gap-3.5">
            <a
              aria-current={section === "playground" ? "page" : undefined}
              className={navLinkClass(section === "playground")}
              href={meta.href}
            >
              Playground
            </a>
            <a
              aria-current={section === "docs" ? "page" : undefined}
              className={navLinkClass(section === "docs")}
              href={meta.docsHref}
            >
              Docs
            </a>
          </nav>
        </div>
        <div className="flex shrink-0 items-center gap-4">
          <a
            className="text-[13px] font-medium text-muted hover:text-ink"
            href={meta.changelogUrl}
            rel="noreferrer"
            target="_blank"
          >
            Changelog
          </a>
          <a
            className="inline-flex items-center gap-1.5 text-[13px] font-medium text-muted hover:text-ink"
            href={meta.githubUrl}
            rel="noreferrer"
            target="_blank"
          >
            <HugeiconsIcon
              aria-hidden="true"
              color="currentColor"
              icon={GithubIcon}
              size={16}
              strokeWidth={1.75}
            />
            GitHub
          </a>
        </div>
      </header>

      {showSplash ? (
        <section
          aria-label={`${meta.label} overview`}
          className="flex min-h-[30vh] flex-col justify-center gap-[18px] px-5 py-7"
        >
          <h1 className="font-display m-0 text-[clamp(2.4rem,5vw,3.6rem)] font-[650] leading-none tracking-tight text-ink">
            {meta.label}
          </h1>
          <div className="inline-flex w-fit max-w-full self-start overflow-hidden rounded-lg border border-soft bg-panel text-ink">
            <div className="flex min-w-0 items-center gap-2 px-3.5 py-2.5">
              <span
                aria-hidden="true"
                className="shrink-0 select-none font-mono text-[13px] text-[#b0afb4]"
              >
                $
              </span>
              <code className="overflow-hidden font-mono text-[13px] tracking-tight text-ellipsis whitespace-nowrap">
                {meta.installCommand}
              </code>
            </div>
            <button
              aria-label={copied ? "Copied" : `Copy ${meta.installCommand}`}
              className={
                copied
                  ? "grid w-[42px] shrink-0 place-items-center border-0 border-l border-soft bg-transparent text-[#176b49]"
                  : "grid w-[42px] shrink-0 cursor-pointer place-items-center border-0 border-l border-soft bg-transparent text-muted hover:bg-[#eeedf0] hover:text-ink"
              }
              onClick={() => {
                void navigator.clipboard.writeText(meta.installCommand).then(() => {
                  setCopied(true);
                  if (copiedResetTimerRef.current !== undefined) {
                    window.clearTimeout(copiedResetTimerRef.current);
                  }
                  copiedResetTimerRef.current = window.setTimeout(() => {
                    setCopied(false);
                    copiedResetTimerRef.current = undefined;
                  }, 1600);
                });
              }}
              type="button"
            >
              <HugeiconsIcon
                altIcon={Tick02Icon}
                color="currentColor"
                icon={Copy01Icon}
                showAlt={copied}
                size={16}
                strokeWidth={1.75}
              />
            </button>
          </div>
        </section>
      ) : null}

      <div className="min-w-0">{children}</div>
    </div>
  );
}
