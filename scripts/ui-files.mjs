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

/** The modules src/ui/main.js imports, directly or through others, as index.html writes their paths. */
export async function mainModules() {
  const root = new URL("../", import.meta.url);
  const found = [new URL("src/ui/main.js", root).href];
  for (const href of found) {
    const text = await readFile(new URL(href), "utf8");
    for (const [, path] of text.matchAll(/^(?:import|export)\b[^;]*?\bfrom\s*"(\.[^"]+)"/gm)) {
      const next = new URL(path, href).href;
      if (!found.includes(next)) found.push(next);
    }
  }
  return found.slice(1).map(href => "./" + href.slice(root.href.length));
}

export async function isLocalFile(url) {
  try {
    return url.protocol === "file:" && (await stat(url)).isFile();
  } catch {
    return false;
  }
}
