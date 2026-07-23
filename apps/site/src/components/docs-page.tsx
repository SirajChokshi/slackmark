import type { ReactElement } from "react";
import { requireSitePackage, type SitePackageId } from "../lib/site-packages.js";

export interface DocsPageProps {
  readonly packageName: SitePackageId;
}

export function DocsPage({ packageName }: DocsPageProps): ReactElement {
  const meta = requireSitePackage(packageName);

  return (
    <article className="mx-auto w-full max-w-2xl px-5 py-10">
      <h1 className="font-display m-0 text-[clamp(1.8rem,3.5vw,2.4rem)] font-[650] tracking-tight text-ink">
        Docs
      </h1>
      <p className="mt-3 mb-0 text-[15px] leading-relaxed text-muted">
        Quick start for <code className="font-mono text-[13px] text-ink">{meta.label}</code>. Fuller
        guides will land here; the playground is the best place to poke around today.
      </p>

      <h2 className="mt-10 mb-3 text-[15px] font-bold tracking-tight text-ink">Install</h2>
      <pre className="m-0 overflow-x-auto rounded-lg border border-soft bg-panel px-4 py-3 font-mono text-[13px] text-ink">
        {meta.installCommand}
      </pre>

      <h2 className="mt-10 mb-3 text-[15px] font-bold tracking-tight text-ink">Next</h2>
      <ul className="m-0 grid list-disc gap-2 pl-5 text-[15px] text-ink/90">
        <li>
          Open the{" "}
          <a
            className="underline decoration-soft underline-offset-2 hover:decoration-ink"
            href={meta.href}
          >
            playground
          </a>{" "}
          to try live examples.
        </li>
        <li>
          Read the package README on{" "}
          <a
            className="underline decoration-soft underline-offset-2 hover:decoration-ink"
            href={meta.githubUrl}
            rel="noreferrer"
            target="_blank"
          >
            GitHub
          </a>
          .
        </li>
      </ul>
    </article>
  );
}
