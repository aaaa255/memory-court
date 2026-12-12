import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import index from "../cases/index.json" with { type: "json" };
import { readDocumentation, readProjectText } from "../scripts/docs-files.mjs";
import { isLocalFile } from "../scripts/ui-files.mjs";
import { judges, load, materializeVariant, run } from "../src/engine/index.js";
import { links, REPO_URL } from "../src/ui/config.js";
import { parseRoute } from "../src/ui/router.js";

function localReferences(text) {
  const markdown = [...text.matchAll(/!?\[[^\]\n]+\]\(\s*(?:<([^>\n]+)>|([^\s)]+))\s*\)/g)]
    .map(match => ({ path: match[1] ?? match[2], image: match[0].startsWith("!") }));
  const html = [...text.matchAll(/<(a|img)\b[^>]*\b(?:href|src)="([^"]+)"[^>]*>/gi)]
    .map(match => ({ path: match[2], image: match[1].toLowerCase() === "img" }));
  const definitions = [...text.matchAll(/^\s*\[[^\]\n]+\]:\s*(?:<([^>\n]+)>|([^\s]+))/gm)]
    .map(match => ({ path: match[1] ?? match[2], image: false }));
  return [...markdown, ...html, ...definitions]
    .filter(({ path }) => !/^(?:#|[a-z][a-z0-9+.-]*:|\/\/)/i.test(path));
}

// The anchors GitHub gives headings: lower case, punctuation dropped, a hyphen for each space.
function anchors(text) {
  return new Set([...text.matchAll(/^#{1,6}\s+(.+?)\s*$/gm)]
    .map(match => match[1].toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, "").replace(/\s/g, "-")));
}

async function checkAnchor(target, from) {
  const heading = decodeURIComponent(target.hash.slice(1));
  target.hash = "";
  target.search = "";
  assert.ok(await isLocalFile(target), from + " links to missing " + target.pathname);
  if (heading && target.pathname.endsWith(".md")) {
    assert.ok(anchors(await readFile(target, "utf8")).has(heading), from + " links to a missing heading #" + heading);
  }
}

test("documentation links and images resolve to local files and headings", async () => {
  const documents = await readDocumentation();
  for (const { url, text } of documents) {
    for (const { path } of localReferences(text)) await checkAnchor(new URL(path, url), url.pathname);
    for (const [, heading] of text.matchAll(/\]\(#([^)\s]+)\)/g)) {
      assert.ok(anchors(text).has(decodeURIComponent(heading)), url.pathname + " links to a missing heading #" + heading);
    }
  }
  // The site's own links into the guides: local paths, or the same files on GitHub once REPO_URL is set.
  const site = new URL("../index.html", import.meta.url);
  const blob = REPO_URL.replace(/\/$/, "") + "/blob/HEAD/";
  for (const href of Object.values(links)) {
    const local = href.startsWith("./") ? href : REPO_URL && href.startsWith(blob) ? "./" + href.slice(blob.length) : "";
    if (local) await checkAnchor(new URL(local, site), "config.js");
  }
});

test("the documented starter case validates and stays outside the library", async () => {
  const { text } = await readProjectText("docs/templates/case.json");
  const { case: template, errors, warnings } = load(text);
  assert.deepEqual(errors, []);
  assert.deepEqual(warnings, []);
  assert.deepEqual([
    template.actors.length, template.claims.length, template.exhibits.length, template.checkpoints.length,
  ], [2, 1, 4, 2]);
  const rename = `The template's ID "${template.id}" is in the library. Give your case its own ID: see step 2 of docs/write-a-case.md.`;
  assert.equal(index.some(entry => entry.id === template.id), false, rename);
  assert.equal(await isLocalFile(new URL("../cases/" + template.id + "/case.json", import.meta.url)), false, rename);
});

test("the five-exhibit case in the writing guide validates with no reference disagreement", async () => {
  const { text } = await readProjectText("docs/write-a-case.md");
  const example = text.split("## Five-exhibit example")[1]?.match(/```json\r?\n([\s\S]+?)\r?\n```/)?.[1];
  assert.ok(example);
  const { case: caseData, errors, warnings } = load(example);
  assert.deepEqual(errors, []);
  assert.deepEqual(warnings, []);
  assert.equal(caseData.exhibits.length, 5);

  const changes = [
    input => { input.exhibits[1].actorId = "ghost"; },
    input => { input.exhibits[1].basis.from = "e99"; },
    input => { input.exhibits[1].basis.from = "e5"; },
    input => { input.exhibits[2].actorId = "nora"; },
    input => { input.checkpoints[0].rationale = {}; },
    input => { input.checkpoints[0].valueId = "locked"; },
  ];
  for (const change of changes) {
    const broken = JSON.parse(example);
    change(broken);
    const [diagnostic] = load(broken).errors;
    assert.ok(diagnostic && text.includes(diagnostic), diagnostic ?? "Missing validator diagnostic");
  }
});

test("the example judge in the judge guide runs and counts origins, not repeats", async () => {
  const { text } = await readProjectText("docs/add-a-judge.md");
  const source = text.split("## Example policy")[1]?.match(/```js\r?\n([\s\S]+?)\r?\n```/)?.[1];
  assert.ok(source);
  const engine = new URL("../src/engine/", import.meta.url);
  const code = source
    .replace(`"../model.js"`, JSON.stringify(new URL("model.js", engine).href))
    .replace(`"./common.js"`, JSON.stringify(new URL("judges/common.js", engine).href));
  const example = await import("data:text/javascript," + encodeURIComponent(code));
  for (const field of ["name", "creed", "rule"]) {
    assert.ok(example.meta[field].en, "meta." + field + " needs English");
  }

  const { case: release } = load((await readProjectText("cases/release-fork/case.json")).text);
  const { steps } = run(release, example["distinct-sources"]);
  const compatibility = id => steps.find(step => step.exhibitId === id).verdicts.compat_v2;
  assert.deepEqual([compatibility("e6").status, compatibility("e6").valueId], ["unverified", "pass"]);
  assert.equal(compatibility("e7").status, "withdrawn");
});

// The docs link replays on the local preview. Only the part from #/ is checked, so the links stay checked when they
// point at another port or the live demo.
test("every replay link in the docs opens a real case, timeline, step and judge", async () => {
  const library = new Map();
  for (const { id } of index) library.set(id, load((await readProjectText(`cases/${id}/case.json`)).text).case);
  let checked = 0;
  for (const { url, text } of await readDocumentation()) {
    const targets = [...text.matchAll(/\]\(([^)\s]+)\)|<(https?:\/\/[^>\s]+)>/g)]
      .map(match => match[1] ?? match[2]).filter(target => target.includes("#/"));
    for (const target of targets) {
      const where = url.pathname.split("/").slice(-2).join("/") + ": " + target;
      const route = parseRoute(target.slice(target.indexOf("#/")));
      assert.notEqual(route.page, "not-found", where);
      checked++;
      if (route.page !== "case") continue;
      const original = library.get(route.id);
      assert.ok(original, where + " names no case in cases/index.json");
      let timeline = original;
      if (route.variant) {
        const variant = materializeVariant(original, route.variant);
        assert.deepEqual(variant.errors, [], where);
        timeline = variant.case;
      }
      if (route.step) assert.ok(timeline.exhibits.some(exhibit => exhibit.id === route.step), where + " names a missing step");
      for (const judgeId of [route.left, route.right].filter(Boolean)) {
        assert.ok(Object.hasOwn(judges, judgeId), where + " names an unknown judge");
      }
    }
  }
  assert.ok(checked >= 7, "the failure zoo and the judge guide link replays");
});
