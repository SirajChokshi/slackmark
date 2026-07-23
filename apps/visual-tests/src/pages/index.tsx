import type { ReactElement } from "react";

export default async function HomePage(): Promise<ReactElement> {
  return (
    <>
      <title>Block Kit Visual Harness</title>
      <p>
        Visual parity harness lives at <a href="/visual">/visual</a>.
      </p>
    </>
  );
}

export async function getConfig(): Promise<{ readonly render: "static" }> {
  return {
    render: "static",
  };
}
