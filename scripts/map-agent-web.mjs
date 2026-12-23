import { readFile, writeFile } from "node:fs/promises";
import { buildWebMap, networkAddress, networkCalls, networkFile, parseDirectory } from "../src/agent/web-map.js";
import { readOptions } from "./options.mjs";
import { placeSites } from "./place-sites.mjs";

const DIRECTORY = "https://raw.githubusercontent.com/cognizant-ai-labs/agentic-web/main/docs/agentic_websites.md";
const TIMEOUT_MS = 15000;
const MAX_BYTES = 2 * 1024 * 1024;
const PARALLEL = 8;

const usage = `Usage: node scripts/map-agent-web.mjs [--directory <file or url>] [--out <file>] [--places]

Reads the open agentic web challenge's directory of agentic websites, fetches
each listed site's network file, and writes which sites can ask which to <file>,
data/agent-web.json unless you name another. The directory comes from GitHub
unless you name a saved copy or another address. When a listed network file
does not answer, the same file name is tried on the site's own page address.
When most files do not answer, nothing is written.

With --places it reads nothing from the web. It only gives the sites already in
<file> new places on the AI map.`;

async function fetchText(url) {
  const response = await fetch(url, {
    signal: AbortSignal.timeout(TIMEOUT_MS),
    headers: { accept: "application/json, text/plain;q=0.9", "user-agent": "memory-court-agent-web-map" },
  });
  if (!response.ok) throw new Error("HTTP " + response.status);
  const parts = [];
  let size = 0;
  for await (const part of response.body) {
    size += part.length;
    if (size > MAX_BYTES) throw new Error("larger than 2 MB");
    parts.push(part);
  }
  return Buffer.concat(parts).toString("utf8");
}

// A listed network file, or the same file name on the site's own page address when the listed one fails.
async function readNetwork(site) {
  if (!site.link) return { error: "no network link" };
  const listed = networkFile(site.link);
  const tries = [listed];
  const fallback = new URL(listed.split("/").pop(), site.page.endsWith("/") ? site.page : site.page + "/").href;
  if (fallback !== listed) tries.push(fallback);
  let error;
  for (const file of tries) {
    try {
      const calls = networkCalls(JSON.parse(await fetchText(file)));
      const addresses = [...new Set([networkAddress(file), networkAddress(listed)].filter(Boolean))];
      return { addresses, calls };
    } catch (problem) {
      error = problem.name === "TimeoutError" ? "no answer in 15 s" : problem.message;
    }
  }
  return { addresses: [networkAddress(listed)].filter(Boolean), error };
}

// One line per site, per link and per place, so a refresh shows as a short diff.
async function writeMap(out, map) {
  const field = ([key, value]) => Array.isArray(value) && value.length > 0
    ? `  ${JSON.stringify(key)}: [\n${value.map(item => "    " + JSON.stringify(item)).join(",\n")}\n  ]`
    : `  ${JSON.stringify(key)}: ${JSON.stringify(value)}`;
  await writeFile(out, "{\n" + Object.entries({ ...map, places: placeSites(map) }).map(field).join(",\n") + "\n}\n");
}

async function main() {
  const options = readOptions(process.argv.slice(2), {
    directory: { type: "string" },
    out: { type: "string" },
    places: { type: "boolean" },
  }, usage);
  if (!options) return;
  const out = options.out ?? new URL("../data/agent-web.json", import.meta.url);
  if (options.places) {
    const map = JSON.parse(await readFile(out, "utf8"));
    await writeMap(out, map);
    console.log(`Placed ${map.sites.length} sites.`);
    return;
  }
  const source = options.directory ?? DIRECTORY;
  const markdown = /^https?:\/\//.test(source) ? await fetchText(source) : await readFile(source, "utf8");
  const sites = parseDirectory(markdown);
  if (sites.length === 0) throw new Error(`No sites found in ${source}.`);

  const entries = new Array(sites.length);
  let next = 0;
  await Promise.all(Array.from({ length: PARALLEL }, async () => {
    while (next < sites.length) {
      const index = next++;
      entries[index] = { ...sites[index], ...await readNetwork(sites[index]) };
    }
  }));

  const map = buildWebMap(entries, new Date().toISOString().slice(0, 10));
  if (map.unread.length > map.sites.length / 2) {
    throw new Error(`Only ${map.sites.length - map.unread.length} of ${map.sites.length} network files could be read, so nothing was written. Check the connection and run it again.`);
  }
  await writeMap(out, map);
  const listed = new Set(map.sites.map(site => site.id));
  const between = map.asks.filter(([, to]) => listed.has(to)).length;
  console.log(`Read ${map.sites.length - map.unread.length} of ${map.sites.length} network files. ` +
    `${between} links join listed sites; ${map.asks.length - between} lead to networks the directory does not list.`);
  for (const entry of entries.filter(item => item.error)) console.log(`  Not read: ${entry.name} (${entry.error})`);
}

main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
