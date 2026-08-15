/* Harness styles first, then react-blockkit StyleX so Block Kit owns the
   cascade; capture-time fonts last so their faces win font matching. */
import "../styles.css";
import "react-blockkit/styles.css";
import "../fonts.css";

import type { ReactElement, ReactNode } from "react";

interface RootLayoutProps {
  readonly children: ReactNode;
}

export default async function RootLayout({ children }: RootLayoutProps): Promise<ReactElement> {
  return (
    <>
      <meta name="robots" content="noindex" />
      <main>{children}</main>
    </>
  );
}

export async function getConfig(): Promise<{ readonly render: "static" }> {
  return {
    render: "static",
  };
}
