import { readdir, readFile, stat } from "node:fs/promises";

async function filesIn(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = await Promise.all(entries.map(entry => {
    const url = new URL(entry.name + (entry.isDirectory() ? "/" : ""), directory);
    return entry.isDirectory() ? filesIn(url) : url;
  }));
  return files.flat();
}

export async function readUiSources() {
  const urls = await filesIn(new URL("../src/ui/", import.meta.url));
  return Promise.all(urls.filter(url => url.pathname.endsWith(".js"))
    .map(async url => ({ url, text: await readFile(url, "utf8") })));
}

export async function readEntryPage() {
  const url = new URL("../index.html", import.meta.url);
  return { url, text: await readFile(url, "utf8") };
}

export async function isLocalFile(url) {
  try {
    return url.protocol === "file:" && (await stat(url)).isFile();
  } catch {
    return false;
  }
}
