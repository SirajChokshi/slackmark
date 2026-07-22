import "react-blockkit/styles.css";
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
        content="Compile extended Markdown to Slack Block Kit with slackmark, or render Block Kit JSON in React with react-blockkit."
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
