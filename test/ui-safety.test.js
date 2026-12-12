import assert from "node:assert/strict";
import test from "node:test";
import { isLocalFile, readEntryPage, readUiSources } from "../scripts/ui-files.mjs";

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
  assert.ok(text.includes("default-src 'self'; img-src 'self' data:; style-src 'self'; script-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'"));
  const assets = [...text.matchAll(/<(?:script|link)\b[^>]*\b(?:src|href)="([^"]+)"/g)];
  assert.equal(assets.length, 3);
  for (const [, path] of assets) {
    assert.ok(path.startsWith("./"), path);
    assert.ok(await isLocalFile(new URL(path, url)), path);
  }
});
