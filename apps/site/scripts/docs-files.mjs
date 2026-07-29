import { readdir } from "node:fs/promises";
import path from "node:path";

export async function findDocsFiles(directory, extensions = [".mdx"]) {
  const files = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const target = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await findDocsFiles(target, extensions)));
    } else if (extensions.some((extension) => entry.name.endsWith(extension))) {
      files.push(target);
    }
  }
  return files;
}
