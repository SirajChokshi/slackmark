/* Tailwind first, then react-blockkit — StyleX layers must be declared after
   Tailwind's base/utilities or preflight wins the cascade and nukes Block Kit.
   Vercel builds this app alone; packages/*/dist come from prepare:packages
   via apps/site/vercel.json buildCommand (not the plain build script). */
import "../styles.css";
import "react-blockkit/styles.css";

import type { ReactElement, ReactNode } from "react";

interface RootLayoutProps {
  readonly children: ReactNode;
}

export default async function RootLayout({ children }: RootLayoutProps): Promise<ReactElement> {
  return (
    <>
      <link href="https://fonts.googleapis.com" rel="preconnect" />
      <link crossOrigin="anonymous" href="https://fonts.gstatic.com" rel="preconnect" />
      <link
        href="https://fonts.googleapis.com/css2?family=Fredoka:wght@400..700&display=swap"
        rel="stylesheet"
      />
      <meta
        name="description"
        content="Edit Slack Block Kit JSON and inspect a live isolated React preview."
      />
      <meta name="theme-color" content="#ffffff" />
      <main>{children}</main>
    </>
  );
}

export async function getConfig(): Promise<{ readonly render: "static" }> {
  return {
    render: "static",
  };
}
