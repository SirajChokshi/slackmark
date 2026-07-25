#!/usr/bin/env node
/**
 * Verifies every code fence in the slackmark docs. Each fence declares how it
 * is checked in its *meta* (the text after the language tag), never in the code
 * body — readers copy the body, so build metadata must not live there.
 *
 *   ```ts snippet=compile
 *     Synthesized into a standalone .mts and typechecked. For short,
 *     self-contained snippets.
 *
 *   ```ts snippet=excerpt source="<repo path>" region="<name>"
 *     Byte-compared against the named `// #region` of a real file that the
 *     owning package already typechecks (and often executes). Strongest tier:
 *     the full program is compiled under the repo's own strict config rather
 *     than a synthesized fragment under a looser ad-hoc one.
 *
 *   ```ts snippet=fragment note="<why>"
 *     Exempt. The note is required so every exemption is a decision someone
 *     wrote down.
 *
 * Fences are discovered by walking the docs tree, so a new page cannot be
 * silently unverified. Only exemptions are enumerated (EXEMPT_PREFIXES).
 *
 * Pass --fix to rewrite excerpt fences from their source regions.
 */
import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DOCS_ROOT = path.join(ROOT, "apps/site/src/docs");
const EXTRA_TARGETS = ["packages/node-renderers/README.md"];

/**
 * react-blockkit's docs describe a React component library whose snippets need
 * a JSX/React toolchain the snippet harness does not set up. They are exempt
 * until that harness exists; everything under slackmark/ is checked.
 */
const EXEMPT_PREFIXES = ["react-blockkit/"];

const CODE_LANGUAGES = new Set(["ts", "tsx", "js", "jsx", "mjs"]);
const FENCE_RE = /^```(\w+)([^\n]*)\n([\s\S]*?)^```/gmu;
const fix = process.argv.includes("--fix");

/** Reads `key="value"` / `key=value` pairs out of a fence's meta string. */
function parseMeta(meta) {
  const out = {};
  for (const match of meta.matchAll(/(\w+)=(?:"([^"]*)"|(\S+))/gu)) {
    out[match[1]] = match[2] ?? match[3] ?? "";
  }
  return out;
}

/**
 * Extracts a `// #region name` … `// #endregion name` span, dedented by its
 * common indent so an excerpt reads naturally on the page.
 */
function readRegion(source, region, where) {
  const lines = source.split("\n");
  const start = lines.findIndex((line) => line.trim() === `// #region ${region}`);
  const end = lines.findIndex((line) => line.trim() === `// #endregion ${region}`);
  if (start === -1 || end === -1 || end < start) {
    throw new Error(`${where}: no \`// #region ${region}\` … \`// #endregion ${region}\` span`);
  }
  const body = lines.slice(start + 1, end);
  const indents = body
    .filter((line) => line.trim() !== "")
    .map((line) => line.length - line.trimStart().length);
  const strip = indents.length === 0 ? 0 : Math.min(...indents);
  return body
    .map((line) => line.slice(strip))
    .join("\n")
    .trim();
}

async function walk(directory) {
  const out = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const target = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      out.push(...(await walk(target)));
    } else if (entry.name.endsWith(".mdx")) {
      out.push(target);
    }
  }
  return out;
}

const docsFiles = (await walk(DOCS_ROOT)).filter((file) => {
  const relative = path.relative(DOCS_ROOT, file).replaceAll("\\", "/");
  return !EXEMPT_PREFIXES.some((prefix) => relative.startsWith(prefix));
});
const targets = [
  ...docsFiles.map((file) => path.relative(ROOT, file).replaceAll("\\", "/")),
  ...EXTRA_TARGETS,
].sort();

const compiled = [];
const sourceCache = new Map();
let fragments = 0;
let excerpts = 0;
let rewritten = 0;

for (const target of targets) {
  const absolute = path.join(ROOT, target);
  let source = await readFile(absolute, "utf8");
  const replacements = [];
  let index = 0;

  for (const match of source.matchAll(FENCE_RE)) {
    const [language, meta, body] = [match[1], match[2] ?? "", match[3] ?? ""];
    index += 1;
    if (!CODE_LANGUAGES.has(language)) {
      continue;
    }
    const where = `${target} fence ${String(index)} (${language})`;
    const options = parseMeta(meta);
    const kind = options["snippet"];

    if (body.startsWith("// snippet:")) {
      throw new Error(
        `${where}: snippet label found in the code body. Move it to the fence meta, ` +
          "e.g. ```ts snippet=compile — readers copy the body.",
      );
    }

    if (kind === "compile") {
      compiled.push({ target, index, source: body });
    } else if (kind === "fragment") {
      if ((options["note"] ?? "") === "") {
        throw new Error(`${where}: snippet=fragment requires note="why this is exempt"`);
      }
      fragments += 1;
    } else if (kind === "excerpt") {
      const from = options["source"] ?? "";
      const region = options["region"] ?? "";
      if (from === "" || region === "") {
        throw new Error(`${where}: snippet=excerpt requires source="<path>" and region="<name>"`);
      }
      if (!sourceCache.has(from)) {
        const text = await readFile(path.join(ROOT, from), "utf8").catch(() => undefined);
        if (text === undefined) {
          throw new Error(`${where}: source="${from}" does not exist`);
        }
        sourceCache.set(from, text);
      }
      const expected = readRegion(sourceCache.get(from), region, where);
      if (body.trim() !== expected) {
        if (fix) {
          // Splice by offset, never by text search: two fences in one page can
          // share a body, and replacing the wrong one would silently corrupt it.
          const bodyStart = match.index + match[0].indexOf("\n") + 1;
          replacements.push({ bodyStart, bodyEnd: bodyStart + body.length, expected });
          rewritten += 1;
        } else {
          throw new Error(
            `${where}: excerpt no longer matches region "${region}" of ${from}.\n` +
              "Run `pnpm check:node-doc-snippets --fix` to resync, then reread the prose around it.",
          );
        }
      }
      excerpts += 1;
    } else {
      throw new Error(
        `${where}: no snippet label. Add snippet=compile, ` +
          'snippet=excerpt source="…" region="…", or snippet=fragment note="…" to the fence meta.',
      );
    }
  }

  if (fix && replacements.length > 0) {
    for (const { bodyStart, bodyEnd, expected } of replacements.reverse()) {
      source = `${source.slice(0, bodyStart)}${expected}\n${source.slice(bodyEnd)}`;
    }
    await writeFile(absolute, source, "utf8");
  }
}

// The temp directory must live inside packages/node-renderers: `slackmark`
// resolves through that package's node_modules and `slackmark-node` resolves
// only via Node's package self-reference, which needs the nearest ancestor
// package.json to be slackmark-node's own.
const temporary = await mkdtemp(path.join(ROOT, "packages/node-renderers/.node-doc-snippets-"));
try {
  const files = [];
  for (const [index, snippet] of compiled.entries()) {
    const filename = `snippet-${String(index)}.mts`;
    files.push(filename);
    await writeFile(path.join(temporary, filename), `${snippet.source}\n`, "utf8");
  }
  await writeFile(
    path.join(temporary, "tsconfig.json"),
    `${JSON.stringify(
      {
        compilerOptions: {
          erasableSyntaxOnly: true,
          exactOptionalPropertyTypes: true,
          isolatedModules: true,
          lib: ["es2023", "dom", "esnext.disposable"],
          module: "nodenext",
          moduleResolution: "nodenext",
          noEmit: true,
          skipLibCheck: true,
          strict: true,
          target: "es2023",
          types: ["node"],
          verbatimModuleSyntax: true,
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
  fix
    ? `check-node-doc-snippets: resynced ${String(rewritten)} excerpt(s)\n`
    : `check-node-doc-snippets: ok (${String(compiled.length)} compiled, ` +
        `${String(excerpts)} excerpts, ${String(fragments)} fragments, ` +
        `${String(targets.length)} files)\n`,
);
