import { readFile, writeFile } from "node:fs/promises";

const [sourcePath, targetPath] = process.argv.slice(2);
if (sourcePath === undefined || targetPath === undefined) {
  throw new Error("Usage: emit-cjs-declaration.mjs <source.d.ts> <target.d.cts>");
}

const declaration = await readFile(sourcePath, "utf8");
await writeFile(targetPath, declaration, "utf8");
