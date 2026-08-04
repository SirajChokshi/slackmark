#!/usr/bin/env node

import { readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const PNPM_STORE_MARKER = "/node_modules/.pnpm/";
const NESTED_MODULE_MARKER = "/node_modules/";
// The StyleX npm package restricts `files` to `lib/*`, so its repository LICENSE
// is unavailable in node_modules. Retain the canonical text from facebook/stylex.
const STYLEX_LICENSE = `MIT License

Copyright (c) Meta Platforms, Inc. and affiliates.

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.`;
const LICENSE_OVERRIDES = new Map([["@stylexjs/stylex", STYLEX_LICENSE]]);

const [mode, sourceMapArgument, noticeArgument, canonicalNoticeArgument] = process.argv.slice(2);
if (
  !["--check", "--verify-artifact", "--write"].includes(mode) ||
  sourceMapArgument === undefined ||
  noticeArgument === undefined ||
  (mode === "--verify-artifact" && canonicalNoticeArgument === undefined)
) {
  throw new Error(
    "Usage: generate-bundled-notices.mjs " +
      "(--check|--write) <source-map> <notice> | " +
      "--verify-artifact <source-map> <packed-notice> <canonical-notice>",
  );
}

const sourceMapPath = path.resolve(sourceMapArgument);
const noticePath = path.resolve(noticeArgument);
const bundledPackages = await readBundledPackages(sourceMapPath);

if (mode === "--verify-artifact") {
  await verifyArtifact(noticePath, path.resolve(canonicalNoticeArgument), bundledPackages);
} else {
  const expected = await renderNotice(bundledPackages);
  if (mode === "--write") {
    await writeFile(noticePath, expected, "utf8");
    process.stdout.write(`bundled-notices: wrote ${noticePath}\n`);
  } else {
    const actual = await readFile(noticePath, "utf8");
    if (actual !== expected) {
      throw new Error(
        `${noticePath} is stale; regenerate it with:\n` +
          `node scripts/generate-bundled-notices.mjs --write ${sourceMapArgument} ${noticeArgument}`,
      );
    }
    process.stdout.write(`bundled-notices: ${bundledPackages.length} packages current\n`);
  }
}

async function readBundledPackages(mapPath) {
  const sourceMap = JSON.parse(await readFile(mapPath, "utf8"));
  if (!Array.isArray(sourceMap.sources)) {
    throw new Error(`${mapPath} has no source inventory`);
  }

  const packages = new Map();
  for (const source of sourceMap.sources) {
    if (typeof source !== "string") {
      throw new Error(`${mapPath} contains a non-string source path`);
    }
    const bundledPackage = bundledPackageFromSource(mapPath, source);
    if (bundledPackage !== undefined) {
      packages.set(bundledPackage.reference, bundledPackage);
    }
  }
  return [...packages.values()].sort((left, right) =>
    left.reference.localeCompare(right.reference),
  );
}

function bundledPackageFromSource(mapPath, source) {
  const normalized = source.replaceAll("\\", "/");
  const storeStart = normalized.indexOf(PNPM_STORE_MARKER);
  if (storeStart === -1) {
    return undefined;
  }

  const storeReferenceStart = storeStart + PNPM_STORE_MARKER.length;
  const nestedModulesStart = normalized.indexOf(NESTED_MODULE_MARKER, storeReferenceStart);
  if (nestedModulesStart === -1) {
    throw new Error(`Cannot identify bundled package in source: ${source}`);
  }

  const storeReference = normalized.slice(storeReferenceStart, nestedModulesStart);
  const packagePath = normalized.slice(nestedModulesStart + NESTED_MODULE_MARKER.length);
  const pathSegments = packagePath.split("/");
  const packageSegmentCount = pathSegments[0]?.startsWith("@") === true ? 2 : 1;
  const name = pathSegments.slice(0, packageSegmentCount).join("/");
  const versionSeparator = storeReference.lastIndexOf("@");
  const version = storeReference.slice(versionSeparator + 1).split("_", 1)[0];
  if (name.length === 0 || versionSeparator < 1 || version === undefined || version.length === 0) {
    throw new Error(`Cannot identify bundled package reference in source: ${source}`);
  }

  const withinPackage = pathSegments.slice(packageSegmentCount);
  let packageRoot = path.dirname(path.resolve(path.dirname(mapPath), source));
  for (let index = 1; index < withinPackage.length; index += 1) {
    packageRoot = path.dirname(packageRoot);
  }

  return {
    name,
    packageRoot,
    reference: `${name}@${version}`,
  };
}

async function renderNotice(packages) {
  const byLicense = new Map();
  for (const bundledPackage of packages) {
    const license = await readPackageLicense(bundledPackage);
    const references = byLicense.get(license) ?? [];
    references.push(bundledPackage.reference);
    byLicense.set(license, references);
  }

  const groups = [...byLicense]
    .map(([license, references]) => ({ license, references: references.sort() }))
    .sort((left, right) => left.references[0].localeCompare(right.references[0]));
  const parts = [
    "# Third-party notices",
    "",
    "`react-blockkit` bundles the packages listed below into its ESM and CommonJS",
    "artifacts. License texts are reproduced verbatim and grouped when identical.",
    "",
  ];

  for (const [index, group] of groups.entries()) {
    parts.push(`## License group ${String(index + 1)}`, "", "Covered packages:", "");
    for (const reference of group.references) {
      parts.push(`- \`${reference}\``);
    }
    parts.push("", "```text", group.license, "```", "");
  }
  return `${parts.join("\n").trimEnd()}\n`;
}

async function readPackageLicense(bundledPackage) {
  const override = LICENSE_OVERRIDES.get(bundledPackage.name);
  if (override !== undefined) {
    return override;
  }

  const entries = await readdir(bundledPackage.packageRoot, { withFileTypes: true });
  const licenseFile = entries
    .filter((entry) => entry.isFile() && /^licen[cs]e(?:\..+)?$/i.test(entry.name))
    .map((entry) => entry.name)
    .sort()[0];
  if (licenseFile === undefined) {
    throw new Error(`No license file found for ${bundledPackage.reference}`);
  }
  return (await readFile(path.join(bundledPackage.packageRoot, licenseFile), "utf8")).trim();
}

async function verifyArtifact(notice, canonicalNotice, packages) {
  const [contents, canonicalContents] = await Promise.all([
    readFile(notice, "utf8"),
    readFile(canonicalNotice, "utf8"),
  ]);
  if (contents !== canonicalContents) {
    throw new Error(`${notice} does not exactly match the build-verified notice`);
  }
  const missing = packages
    .map((bundledPackage) => bundledPackage.reference)
    .filter((reference) => !contents.includes(`\`${reference}\``));
  if (missing.length > 0) {
    throw new Error(`Bundled packages missing from ${notice}: ${missing.join(", ")}`);
  }
  process.stdout.write(`bundled-notices: ${packages.length} packed packages covered\n`);
}
