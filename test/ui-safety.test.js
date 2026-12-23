import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { API_KEY_PROVIDERS } from "../runtime/ui.js";
import { isLocalFile, mainModules, readEntryPage, readUiSources } from "../scripts/ui-files.mjs";

test("UI code renders without unsafe HTML insertion", async () => {
  const sources = await readUiSources();
  assert.ok(sources.length > 10);
  for (const { url, text } of sources) {
    assert.doesNotMatch(text, /\b(?:innerHTML|outerHTML|insertAdjacentHTML)\b|\bdocument\s*\.\s*write\b/, url.pathname);
  }
});

test("all relative UI imports resolve to local files", async () => {
  const sources = await readUiSources();
  for (const { url, text } of sources) {
    for (const match of text.matchAll(/(?:\bfrom\s+|\bimport\s*(?:\(\s*)?)(["'])(\.[^"']+)\1/g)) {
      assert.ok(await isLocalFile(new URL(match[2], url)), url.pathname + " imports " + match[2]);
    }
  }
});

test("the entry page has the requested policy and references existing local assets", async () => {
  const { url, text } = await readEntryPage();
  const policy = /http-equiv="Content-Security-Policy" content="([^"]+)"/.exec(text)?.[1] ?? "";
  const directives = Object.fromEntries(policy.split(";").map(part => part.trim().split(/\s+/))
    .map(([name, ...values]) => [name, values]));
  assert.deepEqual(directives["default-src"], ["'self'"]);
  assert.deepEqual(directives["script-src"], ["'self'"]);
  assert.deepEqual(directives["img-src"], ["'self'", "data:"]);
  // The clerk's runtime adds its own <style> element and a few style attributes. Images, fonts and connections stay
  // limited, so styles cannot send anything out.
  assert.deepEqual(directives["style-src"], ["'self'", "'unsafe-inline'"]);
  // Besides this site, the page reaches only AI providers and the partner sites in agent-manifest.json's allowed_peers,
  // each by its exact origin, and a model on the visitor's own computer, whose port is up to them. Frames come only
  // from those partner sites, whose bridges run their shared reads in a hidden frame.
  assert.equal(directives["connect-src"][0], "'self'");
  const own = directives["connect-src"].filter(origin => origin.startsWith("http:"));
  assert.deepEqual(own, ["http://127.0.0.1:*", "http://localhost:*"]);
  for (const origin of directives["connect-src"].slice(1).filter(origin => !own.includes(origin))) {
    assert.equal(new URL(origin).protocol, "https:", origin);
    assert.equal(new URL(origin).origin, origin);
  }
  for (const { name, router } of API_KEY_PROVIDERS) {
    assert.ok(directives["connect-src"].includes(new URL(router).origin), `connect-src lacks ${name}, which the clerk's settings offer`);
  }
  const { allowed_peers: peers } = JSON.parse(await readFile(new URL("../agent-manifest.json", import.meta.url), "utf8"));
  for (const origin of peers) assert.ok(directives["connect-src"].includes(origin), `connect-src lacks the partner ${origin}`);
  assert.deepEqual(directives["frame-src"], ["'self'", ...peers]);
  assert.deepEqual(directives["base-uri"], ["'none'"]);
  assert.deepEqual(directives["form-action"], ["'none'"]);
  const assets = [...text.matchAll(/<(?:script|link)\b[^>]*\b(?:src|href)="([^"]+)"/g)].filter(([tag]) => !tag.includes("modulepreload"));
  assert.equal(assets.length, 3);
  for (const [, path] of assets) {
    assert.ok(path.startsWith("./"), path);
    assert.ok(await isLocalFile(new URL(path, url)), path);
  }
});

test("the entry page preloads what main.js imports", async () => {
  const { text } = await readEntryPage();
  const listed = [...text.matchAll(/<link rel="modulepreload" href="([^"]+)">/g)].map(([, path]) => path);
  const needed = await mainModules();
  assert.deepEqual(listed.filter(path => !needed.includes(path)), [], "index.html preloads modules that main.js no longer imports");
  // A new judge or language works without a line of its own. It only loads a moment later.
  const missing = needed.filter(path => !listed.includes(path) && !/\/(?:judges|locales)\//.test(path));
  assert.deepEqual(missing, [], "index.html lacks a modulepreload line for each of these modules");
});
