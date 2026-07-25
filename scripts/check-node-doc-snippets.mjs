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
 *     owning package already typechecks (and often executes). The *file* gets
 *     the repo's full strict config; the excerpt itself is a slice and may
 *     reference identifiers defined elsewhere in that file.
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
/**
 * react-blockkit documents a React component library whose snippets need a
 * JSX/React toolchain the snippet harness does not set up: the docs pages under
 * react-blockkit/ and the react-renderer package README that feeds them are
 * exempt until that harness exists. Everything else is checked, and package
 * READMEs are discovered rather than listed, so a new package cannot arrive
 * unverified.
 */
const EXEMPT_PREFIXES = ["react-blockkit/"];
const EXEMPT_PACKAGES = new Set(["react-renderer"]);

/**
 * Must stay in sync with the grammars loaded in `apps/site/mdx-rehype-shiki.ts`:
 * a fence tag that highlights but is not listed here would be silently
 * unverified.
 */
const CODE_LANGUAGES = new Set([
  "cjs",
  "cts",
  "js",
  "javascript",
  "mjs",
  "mts",
  "ts",
  "tsx",
  "typescript",
]);

// An un-matched fence is invisible rather than an error, so this has to accept
// every shape CommonMark does: indented fences, more than three backticks, and
// a closing fence whose indentation and trailing whitespace need not match the
// opener's.
const FENCE_RE = /^([ \t]*)(`{3,})(\w+)([^\n]*)\n([\s\S]*?)^[ \t]*\2`*[ \t]*$/gmu;
// Same shapes, but capturing the info string so an untagged fence can be
// rejected instead of skipped.
const ANY_FENCE_RE = /^([ \t]*)(`{3,})(.*)$/u;
const REGION_START_RE = /^\s*\/\/ #region (\S+)\s*$/u;
const REGION_END_RE = /^\s*\/\/ #endregion (\S+)\s*$/u;
const fix = process.argv.includes("--fix");

/** Reads `key="value"` / `key=value` pairs out of a fence's meta string. */
function parseMeta(meta, where) {
  const out = {};
  for (const match of meta.matchAll(/(\w+)=(?:"([^"]*)"|(\S+))/gu)) {
    const key = match[1];
    if (key in out) {
      throw new Error(`${where}: duplicate meta key "${key}"`);
    }
    out[key] = match[2] ?? match[3] ?? "";
  }
  return out;
}

/**
 * Extracts a `// #region name` … `// #endregion name` span, dedented by its
 * common indent so an excerpt reads naturally on the page. Every ambiguous
 * case is an error rather than a silent guess: a duplicated name, a nested
 * marker that would render to the reader, or an empty body.
 */
function readRegion(source, region, where) {
  const lines = source.split("\n");
  const starts = [];
  const ends = [];
  for (const [index, line] of lines.entries()) {
    if (REGION_START_RE.exec(line)?.[1] === region) starts.push(index);
    if (REGION_END_RE.exec(line)?.[1] === region) ends.push(index);
  }
  if (starts.length !== 1 || ends.length !== 1) {
    throw new Error(
      `${where}: region "${region}" must appear exactly once ` +
        `(found ${String(starts.length)} start and ${String(ends.length)} end markers)`,
    );
  }
  const [start] = starts;
  const [end] = ends;
  if (end < start) {
    throw new Error(`${where}: region "${region}" ends before it starts`);
  }
  const body = lines.slice(start + 1, end);
  if (body.some((line) => REGION_START_RE.test(line) || REGION_END_RE.test(line))) {
    throw new Error(
      `${where}: region "${region}" contains a nested region marker, which would render to readers`,
    );
  }
  const indents = body
    .filter((line) => line.trim() !== "")
    .map((line) => line.length - line.trimStart().length);
  if (indents.length === 0) {
    throw new Error(`${where}: region "${region}" is empty`);
  }
  const strip = Math.min(...indents);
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
    } else if (entry.name.endsWith(".mdx") || entry.name.endsWith(".md")) {
      out.push(target);
    }
  }
  return out;
}

const docsFiles = (await walk(DOCS_ROOT)).filter((file) => {
  const relative = path.relative(DOCS_ROOT, file).replaceAll("\\", "/");
  return !EXEMPT_PREFIXES.some((prefix) => relative.startsWith(prefix));
});
const packageReadmes = (await readdir(path.join(ROOT, "packages"), { withFileTypes: true }))
  .filter((entry) => entry.isDirectory() && !EXEMPT_PACKAGES.has(entry.name))
  .map((entry) => `packages/${entry.name}/README.md`);
const targets = [
  ...docsFiles.map((file) => path.relative(ROOT, file).replaceAll("\\", "/")),
  ...packageReadmes,
].sort();

/**
 * An untagged fence still renders (Shiki falls back to plain text), so it is a
 * place TypeScript can hide from every tier. Tag prose output `text`.
 */
function assertFencesTagged(target, source) {
  const lines = source.split("\n");
  let open;
  for (const [line, text] of lines.entries()) {
    const match = ANY_FENCE_RE.exec(text);
    if (match === null) {
      continue;
    }
    const [ticks, info] = [match[2] ?? "", (match[3] ?? "").trim()];
    if (open === undefined) {
      if (info === "") {
        throw new Error(
          `${target}:${String(line + 1)} opens an untagged fence. ` +
            `Tag it with a language, or 'text' if it is not code.`,
        );
      }
      open = ticks;
    } else if (ticks.length >= open.length && info === "") {
      open = undefined;
    }
  }
}

const compiled = [];
const pendingWrites = new Map();
const sourceCache = new Map();
/** Re-indents an excerpt to sit at its fence's indentation. */
function indentBlock(text, indent) {
  if (indent === "") {
    return text;
  }
  return text
    .split("\n")
    .map((line) => (line === "" ? line : `${indent}${line}`))
    .join("\n");
}

/** source path -> region names the docs actually excerpt, for orphan detection. */
const usedRegions = new Map();
let fragments = 0;
let excerpts = 0;
let rewritten = 0;

for (const target of targets) {
  const absolute = path.join(ROOT, target);
  const source = await readFile(absolute, "utf8");
  assertFencesTagged(target, source);
  const replacements = [];
  let index = 0;

  for (const match of source.matchAll(FENCE_RE)) {
    const [indent, language, meta, body] = [
      match[1] ?? "",
      match[3],
      match[4] ?? "",
      match[5] ?? "",
    ];
    index += 1;
    if (!CODE_LANGUAGES.has(language)) {
      continue;
    }
    const where = `${target} fence ${String(index)} (${language})`;
    const options = parseMeta(meta, where);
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
      if ((options["note"] ?? "").trim().length < 8) {
        throw new Error(`${where}: snippet=fragment requires note="why this is exempt"`);
      }
      fragments += 1;
    } else if (kind === "excerpt") {
      const from = options["source"] ?? "";
      const region = options["region"] ?? "";
      if (from === "" || region === "") {
        throw new Error(`${where}: snippet=excerpt requires source="<path>" and region="<name>"`);
      }
      // The tier's whole claim is "this file is compiled by its package". Only
      // packages/*/examples/ is covered by a tsconfig.examples.json, so anything
      // else would quietly be an unverified byte-compare.
      if (!/^packages\/[^/]+\/examples\/[^.]/u.test(from) || from.includes("..")) {
        throw new Error(
          `${where}: source="${from}" must be under packages/<pkg>/examples/, ` +
            "which is what the package typecheck covers",
        );
      }
      if (!sourceCache.has(from)) {
        let text;
        try {
          text = await readFile(path.join(ROOT, from), "utf8");
        } catch (cause) {
          throw new Error(`${where}: cannot read source="${from}"`, { cause });
        }
        sourceCache.set(from, text);
      }
      usedRegions.set(from, (usedRegions.get(from) ?? new Set()).add(region));
      const expected = indentBlock(readRegion(sourceCache.get(from), region, where), indent);
      if (body.trim() !== expected.trim()) {
        if (fix) {
          // Splice by offset, never by text search: two fences in one page can
          // share a body, and String.replace would also eat `$$` in the
          // replacement, which is this project's own display-math syntax.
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
    let next = source;
    for (const { bodyStart, bodyEnd, expected } of replacements.reverse()) {
      next = `${next.slice(0, bodyStart)}${expected}\n${next.slice(bodyEnd)}`;
    }
    pendingWrites.set(absolute, next);
  }
}

// A region nothing excerpts is a marker someone will keep updating for no
// reader. Fail rather than let the example files accumulate dead scaffolding.
const orphans = [];
for (const [from, text] of sourceCache) {
  const used = usedRegions.get(from) ?? new Set();
  for (const line of text.split("\n")) {
    const name = REGION_START_RE.exec(line)?.[1];
    if (name !== undefined && !used.has(name)) {
      orphans.push(`${from}#${name}`);
    }
  }
}
if (orphans.length > 0) {
  throw new Error(`Regions defined but never excerpted: ${orphans.join(", ")}`);
}

// The temp directory must live inside packages/node-renderers: `slackmark`
// resolves through that package's node_modules and `slackmark-node` resolves
// only via Node's package self-reference, which needs the nearest ancestor
// package.json to be slackmark-node's own.
if (compiled.length > 0) {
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
            moduleDetection: "force",
            moduleResolution: "nodenext",
            noEmit: true,
            noFallthroughCasesInSwitch: true,
            noImplicitOverride: true,
            noImplicitReturns: true,
            noPropertyAccessFromIndexSignature: true,
            noUncheckedIndexedAccess: true,
            noUncheckedSideEffectImports: true,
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
}

for (const [absolute, contents] of pendingWrites) {
  await writeFile(absolute, contents, "utf8");
}

process.stdout.write(
  fix
    ? `check-node-doc-snippets: resynced ${String(rewritten)} excerpt(s)\n`
    : `check-node-doc-snippets: ok (${String(compiled.length)} compiled, ` +
        `${String(excerpts)} excerpts, ${String(fragments)} fragments, ` +
        `${String(targets.length)} files)\n`,
);
