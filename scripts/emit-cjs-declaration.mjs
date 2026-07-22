import { readFile, writeFile } from "node:fs/promises";
import { basename } from "node:path";

const [sourcePath, targetPath] = process.argv.slice(2);
if (sourcePath === undefined || targetPath === undefined) {
  throw new Error("Usage: emit-cjs-declaration.mjs <source.d.ts> <target.d.cts>");
}

const sourceMapPath = `${sourcePath}.map`;
const targetMapPath = `${targetPath}.map`;
const declaration = await readFile(sourcePath, "utf8");
const declarationMap = JSON.parse(await readFile(sourceMapPath, "utf8"));

await Promise.all([
  writeFile(
    targetPath,
    declaration.replace(basename(sourceMapPath), basename(targetMapPath)),
    "utf8",
  ),
  writeFile(
    targetMapPath,
    `${JSON.stringify({ ...declarationMap, file: basename(targetPath) })}\n`,
    "utf8",
  ),
]);
