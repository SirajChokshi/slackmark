/* Tailwind first, then react-blockkit — StyleX layers must be declared after
   Tailwind's base/utilities or preflight wins the cascade and nukes Block Kit. */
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
        href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,100..900&display=swap"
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
