import type { ReactElement } from "react";
import { siteContainerClass } from "./chrome.js";

export interface RedirectProps {
  readonly href: string;
}

/** Static-friendly client redirect for retired site routes. */
export function Redirect({ href }: RedirectProps): ReactElement {
  return (
    <>
      <meta content={`0;url=${href}`} httpEquiv="refresh" />
      <script dangerouslySetInnerHTML={{ __html: `location.replace(${JSON.stringify(href)});` }} />
      <p className={`${siteContainerClass} py-6 font-sans text-sm text-muted`}>
        Moved to{" "}
        <a className="text-ink underline" href={href}>
          {href}
        </a>
        .
      </p>
    </>
  );
}
