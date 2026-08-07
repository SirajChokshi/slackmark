import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { finalizeVercelOutput } from "../scripts/finalize-vercel-output.mjs";

interface OutputRoute {
  readonly src?: string;
  readonly headers?: Readonly<Record<string, string>>;
  readonly continue?: boolean;
  readonly handle?: string;
  readonly dest?: string;
}

interface OutputConfig {
  readonly version: number;
  readonly routes: readonly OutputRoute[];
}

const temporaryRoots: string[] = [];

afterEach(async () => {
  await Promise.all(
    temporaryRoots.splice(0).map((root) => rm(root, { force: true, recursive: true })),
  );
});

describe("finalizeVercelOutput", () => {
  it("publishes generated LLM files with explicit text media types", async () => {
    const siteRoot = await mkdtemp(path.join(tmpdir(), "slackmark-site-"));
    temporaryRoots.push(siteRoot);

    const publicRoot = path.join(siteRoot, "dist/public");
    const vercelRoot = path.join(siteRoot, ".vercel/output");
    const staticRoot = path.join(vercelRoot, "static");
    const slackmarkPage = "slackmark/docs/getting-started.md";
    const reactPage = "react-blockkit/docs/getting-started.md";

    await Promise.all([
      mkdir(path.join(publicRoot, "slackmark/docs"), { recursive: true }),
      mkdir(path.join(publicRoot, "react-blockkit/docs"), { recursive: true }),
      mkdir(staticRoot, { recursive: true }),
    ]);
    await Promise.all([
      writeFile(
        path.join(publicRoot, "llms.txt"),
        [
          "# Slackmark",
          "/slackmark/docs/getting-started.md",
          "/react-blockkit/docs/getting-started.md",
        ].join("\n"),
      ),
      writeFile(path.join(publicRoot, "llms-full.txt"), "# Slackmark documentation\n"),
      writeFile(path.join(publicRoot, slackmarkPage), "# Getting started\n\nUse slackmark.\n"),
      writeFile(path.join(publicRoot, reactPage), "# Getting started\n\nUse react-blockkit.\n"),
      writeFile(path.join(publicRoot, "index.html"), "fresh"),
      writeFile(path.join(staticRoot, "index.html"), "stale"),
      writeFile(
        path.join(vercelRoot, "config.json"),
        JSON.stringify({
          version: 3,
          routes: [{ handle: "filesystem" }, { src: "/(.*)", dest: "/RSC/" }],
        }),
      ),
    ]);

    await expect(finalizeVercelOutput({ siteRoot, required: true })).resolves.toBe(true);
    await expect(finalizeVercelOutput({ siteRoot, required: true })).resolves.toBe(true);

    await expect(readFile(path.join(staticRoot, "llms.txt"), "utf8")).resolves.toContain(
      "/react-blockkit/docs/getting-started.md",
    );
    await expect(readFile(path.join(staticRoot, "llms-full.txt"), "utf8")).resolves.toContain(
      "# Slackmark documentation",
    );
    await expect(readFile(path.join(staticRoot, slackmarkPage), "utf8")).resolves.toContain(
      "Use slackmark.",
    );
    await expect(readFile(path.join(staticRoot, reactPage), "utf8")).resolves.toContain(
      "Use react-blockkit.",
    );
    await expect(readFile(path.join(staticRoot, "index.html"), "utf8")).resolves.toBe("fresh");

    const config = JSON.parse(
      await readFile(path.join(vercelRoot, "config.json"), "utf8"),
    ) as OutputConfig;
    const markdownRoutes = config.routes.filter((route) => route.src === "^/.*\\.md$");
    const textRoutes = config.routes.filter((route) => route.src === "^/(?:llms|llms-full)\\.txt$");

    expect(markdownRoutes).toEqual([
      {
        src: "^/.*\\.md$",
        headers: { "content-type": "text/markdown; charset=utf-8" },
        continue: true,
      },
    ]);
    expect(textRoutes).toEqual([
      {
        src: "^/(?:llms|llms-full)\\.txt$",
        headers: { "content-type": "text/plain; charset=utf-8" },
        continue: true,
      },
    ]);
    expect(config.routes).toContainEqual({ handle: "filesystem" });
  });
});
