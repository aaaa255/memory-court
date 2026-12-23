import assert from "node:assert/strict";
import test from "node:test";
import release from "../cases/release-fork/case.json" with { type: "json" };
import { diverge, fork, load, run, t } from "../src/engine/index.js";
import { loadLibrary, problemText } from "../src/ui/data.js";
import { formatExhibitList, language, translate } from "../src/ui/i18n.js";
import {
  buildReplay, evidenceLinks, exhibitLabel, removalIds, replayOptions, stepView, timeline, whatIfEdits,
} from "../src/ui/model.js";
import { caseHref, parseRoute } from "../src/ui/router.js";

const data = load(release).case;

test("the release docket distinguishes the withdrawn record, its echoes and the future", () => {
  const view = stepView(buildReplay(data), 6);
  const rows = new Map(view.rows.map(row => [row.exhibit.id, row]));
  assert.equal(view.current.id, "e7");
  assert.deepEqual([rows.get("e1").fact.state, rows.get("e1").fact.cause], ["retracted", "e7"]);
  for (const id of ["e4", "e5", "e6"]) {
    assert.deepEqual([rows.get(id).fact.state, rows.get(id).fact.cause], ["source-inactive", "e1"]);
    assert.equal(rows.get(id).causeState, "retracted");
    assert.equal(rows.get(id).fact.origin, rows.get("e1").fact.origin);
    assert.equal(rows.get(id).mentions, 4);
  }
  assert.equal(rows.get("e2").fact.state, "active");
  assert.equal(rows.get("e9").fact.state, "future");
  assert.equal(view.left.decision, "go");
  assert.equal(view.right.decision, "hold");
  assert.equal(stepView(buildReplay(data), 8).left.decision, "go");
});

test("exhibit labels include an interested observation as a separate type", () => {
  const model = buildReplay(data);
  const rows = stepView(model, data.exhibits.length - 1).rows;
  assert.deepEqual(rows.map(row => row.label),
    ["record", "record", "observed", "heard", "heard", "observed", "retraction", "self", "record", "note"]);
  const statement = { ...data.exhibits[7], basis: { type: "observed" } };
  assert.equal(exhibitLabel(statement, model.actors.get("rin")), "interested");
});


test("evidence links join echoes to their source and a retraction to what it withdraws", () => {
  const ids = (caseData, links) => links.map(link =>
    [caseData.exhibits[link.from].id, caseData.exhibits[link.to].id, link.retraction]);
  assert.deepEqual(ids(data, evidenceLinks(buildReplay(data))),
    [["e4", "e1", false], ["e5", "e4", false], ["e6", "e1", false], ["e7", "e1", true]]);
  assert.deepEqual(ids(data, evidenceLinks(buildReplay(data), 5)),
    [["e4", "e1", false], ["e5", "e4", false], ["e6", "e1", false]]);
  const independent = timeline(data, "kai-ran-v2").case;
  assert.deepEqual(ids(independent, evidenceLinks(buildReplay(independent))),
    [["e4", "e1", false], ["e5", "e4", false], ["e7", "e1", true]]);
});

test("exhibit number lists use localized punctuation", () => {
  assert.equal(formatExhibitList(["#4", "#5", "#6"], "zh"), "#4、#5、#6");
  assert.equal(formatExhibitList(["#4", "#5", "#6"], "en"), "#4, #5, #6");
});

test("the scrubber marks the first detected error and the earlier provenance branch", () => {
  const original = buildReplay(data);
  assert.deepEqual(original.markers.get("e7"), { checkpoint: true, firstErrors: ["headcount"], branch: false });
  assert.equal([...original.markers.values()].some(mark => mark.firstErrors.includes("provenance")), false);
  const variant = timeline(data, "kai-ran-v2").case;
  const compared = buildReplay(variant, { reference: data });
  assert.equal(compared.markers.get("e6").branch, true);
  assert.equal(compared.markers.get("e5").branch, false);
  assert.equal(diverge(run(data, "provenance"), run(variant, "provenance")).exhibitId, "e7");
});

test("removing the CI record removes all four dependent events", () => {
  const expected = ["e1", "e4", "e5", "e6", "e7"];
  assert.deepEqual(removalIds(data, "e1"), expected);
  const model = buildReplay(data);
  assert.deepEqual(whatIfEdits(model, 6, "e1", "remove").map(edit => edit.exhibitId), expected);
});

test("what-if retractions are bilingual and use the later anchor", () => {
  const model = buildReplay(data);
  const localized = (locale, { actor, number }) =>
    translate(locale, "hypotheticalRetraction", { actor: actor.name[locale], number });
  const [present] = whatIfEdits(model, 5, "e4", "retract", localized);
  assert.equal(present.after, "e6");
  assert.equal(present.exhibit.actorId, "rin");
  assert.equal(present.exhibit.retracts, "e4");
  assert.match(present.exhibit.text.en, /Rin withdraws #4/);
  assert.match(present.exhibit.text.zh, /Rin 撤回 #4/);
  assert.equal(whatIfEdits(model, 0, "e4", "retract", localized)[0].after, "e4");
  assert.deepEqual(whatIfEdits(model, 6, "e7", "retract", localized), []);
  assert.deepEqual(whatIfEdits(model, 6, "e4", "change-basis", localized, "observed"), [
    { type: "change-basis", exhibitId: "e4", basis: { type: "observed" } },
  ]);
  const appended = whatIfEdits(model, 9, "e9", "retract", localized);
  const edited = fork(data, appended).case;
  assert.equal(buildReplay(edited, { reference: data }).markers.get(appended[0].exhibit.id).branch, true);
});

test("a what-if retraction also speaks a case's own default language", () => {
  // The release case written in Spanish first: every text gains an "es" entry, and Spanish is the default.
  const spanish = structuredClone(release);
  (function addSpanish(value) {
    if (value === null || typeof value !== "object") return;
    if (typeof value.en === "string") value.es = "ES " + value.en;
    for (const child of Object.values(value)) addSpanish(child);
  })(spanish);
  spanish.defaultLocale = "es";
  const caseData = load(spanish).case;
  const named = (locale, { actor, number }) =>
    translate(locale, "hypotheticalRetraction", { actor: t(actor.name, locale, "es"), number });
  const edits = whatIfEdits(buildReplay(caseData), 5, "e4", "retract", named);
  assert.deepEqual(Object.keys(edits[0].exhibit.text).sort(), ["en", "es", "zh"]);
  assert.match(edits[0].exhibit.text.es, /ES Rin withdraws #4/);
  assert.deepEqual(fork(caseData, edits).errors, []);
});

test("the hash route round-trips options and unknown values quietly fall back", () => {
  const url = caseHref("release-fork", { step: "e7", variant: "not-real", left: "not-real", right: "latest" });
  const options = replayOptions(data, parseRoute(url));
  assert.deepEqual([options.timeline.id, options.step, options.left, options.right], [null, 6, "headcount", "latest"]);
  assert.equal(replayOptions(data, { step: "unavailable" }).step, 0);
  assert.equal(parseRoute("#/case/%improper").page, "not-found");
  assert.equal(parseRoute("#/docket").page, "docket");
  assert.equal(parseRoute("#/judges").page, "judges");
  assert.equal(parseRoute("#/count").page, "count");
  assert.equal(parseRoute("#/agents").page, "agents");
  assert.equal(parseRoute("").page, "home");
});

test("one bad case stays isolated when the browser loads a library", async () => {
  const fetched = [];
  const fetcher = async url => {
    fetched.push(url.pathname);
    if (url.pathname.endsWith("gone/case.json")) return { ok: false, status: 404 };
    return { ok: true, json: async () => url.pathname.endsWith("index.json")
      ? [{ id: "release-fork" }, { id: "bad-case" }, { id: "gone" }]
      : url.pathname.endsWith("bad-case/case.json") ? { id: "bad-case" } : release };
  };
  const library = await loadLibrary(fetcher);
  assert.equal(fetched.length, 4);
  assert.match(fetched[0], /cases\/index\.json$/);
  assert.deepEqual(library.cases.map(item => item.id), ["release-fork"]);
  assert.equal(library.errors[0].id, "bad-case");
  assert.match(library.errors[0].errors.join("\n"), /schemaVersion/);
  // A file that could not be fetched is reported in the language the page is drawn in, even after a switch.
  const [gone] = library.errors[1].errors;
  assert.equal(problemText(language("en"), gone), "Could not load gone (404).");
  assert.equal(problemText(language("zh"), gone), "无法载入 gone（404）。");
});
