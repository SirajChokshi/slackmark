#!/usr/bin/env node
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const TARGETS = [
  "packages/node-renderers/README.md",
  "apps/site/src/docs/slackmark/getting-started.mdx",
  "apps/site/src/docs/slackmark/guides/validating-output.mdx",
  "apps/site/src/docs/slackmark/rasterize-content/overview.mdx",
  "apps/site/src/docs/slackmark/rasterize-content/custom-renderers.mdx",
  "apps/site/src/docs/slackmark/rasterize-content/upload-to-slack.mdx",
  "apps/site/src/docs/slackmark/rasterize-content/production.mdx",
  "apps/site/src/docs/slackmark/reference/create-node-converter.mdx",
  "apps/site/src/docs/slackmark/reference/node-rendering-advanced.mdx",
];
const FENCE_RE = /```(?:ts|tsx)\n([\s\S]*?)```/gu;

const snippets = [];
let fragments = 0;
for (const target of TARGETS) {
  const source = await readFile(path.join(ROOT, target), "utf8");
  let index = 0;
  for (const match of source.matchAll(FENCE_RE)) {
    const snippet = match[1] ?? "";
    const [marker, ...body] = snippet.split("\n");
    if (marker === "// snippet: compile") {
      snippets.push({ target, index, source: body.join("\n") });
    } else if (marker?.startsWith("// snippet: fragment — ") === true) {
      fragments += 1;
    } else {
      throw new Error(`${target} TypeScript fence ${String(index + 1)} has no snippet label`);
    }
    index += 1;
  }
}

const temporary = await mkdtemp(path.join(ROOT, "packages/node-renderers/.node-doc-snippets-"));
try {
  const files = [];
  for (const [index, snippet] of snippets.entries()) {
    const filename = `snippet-${String(index)}.mts`;
    files.push(filename);
    await writeFile(path.join(temporary, filename), `${snippet.source}\n`, "utf8");
  }
  await writeFile(
    path.join(temporary, "tsconfig.json"),
    `${JSON.stringify(
      {
        compilerOptions: {
          lib: ["es2023", "dom", "esnext.disposable"],
          module: "nodenext",
          moduleResolution: "nodenext",
          noEmit: true,
          skipLibCheck: true,
          strict: true,
          target: "es2023",
          types: ["node"],
        },
        files,
      },
      undefined,
      2,
    )}\n`,
    "utf8",
  );
  const result = spawnSync(
    path.join(ROOT, "node_modules/.bin/tsc"),
    ["-p", path.join(temporary, "tsconfig.json")],
    { cwd: ROOT, encoding: "utf8" },
  );
  if (result.status !== 0) {
    throw new Error(result.stdout + result.stderr);
  }
} finally {
  await rm(temporary, { recursive: true, force: true });
}

process.stdout.write(
  `check-node-doc-snippets: ok (${String(snippets.length)} compiled, ${String(fragments)} labeled fragments, ${String(TARGETS.length)} files)\n`,
);
