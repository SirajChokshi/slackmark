import type { ReactElement } from "react";
import { MarkdownPlayground } from "../components/markdown-playground.js";

export default async function MarkdownPage(): Promise<ReactElement> {
  return (
    <>
      <title>Markdown → Block Kit Playground</title>
      <MarkdownPlayground />
    </>
  );
}

export async function getConfig(): Promise<{ readonly render: "static" }> {
  return {
    render: "static",
  };
}
