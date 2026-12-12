import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const root = new URL("../", import.meta.url);

export async function readProjectText(path) {
  const url = new URL(path, root);
  return { url, text: await readFile(url, "utf8") };
}

export async function readDocumentation() {
  const entries = await readdir(new URL("docs/", root), { recursive: true, withFileTypes: true });
  const docs = entries.filter(entry => entry.isFile() && entry.name.endsWith(".md"));
  const rootFiles = ["README.md", "README.zh-CN.md", "CONTRIBUTING.md"];
  return Promise.all([
    ...rootFiles.map(readProjectText),
    ...docs.map(async entry => {
      const url = pathToFileURL(join(entry.parentPath, entry.name));
      return { url, text: await readFile(url, "utf8") };
    }),
  ]);
}
