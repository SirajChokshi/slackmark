import type { ReactElement } from "react";
import { VisualHarness } from "../components/visual-harness.js";

export default async function VisualPage(): Promise<ReactElement> {
  return (
    <>
      <title>Block Kit Visual Harness</title>
      <VisualHarness />
    </>
  );
}

export async function getConfig(): Promise<{ readonly render: "static" }> {
  return {
    render: "static",
  };
}
