import type { ReactElement } from "react";
import { Redirect } from "../components/redirect.js";

export default async function HomePage(): Promise<ReactElement> {
  return (
    <>
      <title>react-blockkit</title>
      <Redirect href="/react-blockkit" />
    </>
  );
}

export async function getConfig(): Promise<{ readonly render: "static" }> {
  return {
    render: "static",
  };
}
