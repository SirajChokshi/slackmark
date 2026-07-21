import "gfm-to-slack-react/styles.css";
import "../styles.css";

import type { ReactElement, ReactNode } from "react";

interface RootLayoutProps {
  readonly children: ReactNode;
}

export default async function RootLayout({ children }: RootLayoutProps): Promise<ReactElement> {
  return (
    <>
      <meta
        name="description"
        content="Edit Slack Block Kit JSON and inspect a live isolated React preview."
      />
      <meta name="theme-color" content="#eeeef0" />
      <main>{children}</main>
    </>
  );
}

export async function getConfig(): Promise<{ readonly render: "static" }> {
  return {
    render: "static",
  };
}
