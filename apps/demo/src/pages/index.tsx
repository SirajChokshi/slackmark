import type { ReactElement } from "react";
import { Playground } from "../components/playground.js";

export default async function HomePage(): Promise<ReactElement> {
  return (
    <>
      <title>Block Kit React Playground</title>
      <Playground />
    </>
  );
}

export async function getConfig(): Promise<{ readonly render: "static" }> {
  return {
    render: "static",
  };
}
