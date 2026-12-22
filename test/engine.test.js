import assert from "node:assert/strict";
import test from "node:test";
import release from "../cases/release-fork/case.json" with { type: "json" };
import market from "../cases/market-rumor/case.json" with { type: "json" };
import { decide } from "../src/engine/decision.js";
import { dependents, diverge, exhibitStates, fork, judgeInfo, judges, load, materializeVariant, publicView, run, score, t } from "../src/engine/index.js";

const text = { en: "Test exhibit", zh: "测试证物" };
const at = (replay, id) => replay.steps.find(step => step.exhibitId === id);

function valid(data) {
  const result = load(data);
  assert.deepEqual(result.errors, []);
  return result.case;
}

function caseWith(exhibits) {
  const data = structuredClone(market);
  delete data.variants;
  delete data.truth;
  return { ...data, exhibits, checkpoints: [] };
}

function verdict(data, judge = "provenance") {
  return run(valid(data), judge).steps.at(-1).verdicts.east_bridge;
}

test("same-source echoes count as one root, including a witness reading the log", () => {
  const data = valid(release);
  const { compat_v2: result } = at(run(data, "provenance"), "e6").verdicts;
  assert.deepEqual(result.support, ["e1"]);
  assert.deepEqual(result.origins, ["source:ci-1842"]);
  assert.equal(result.mentionCount, 4);
});

test("withdrawal removes dependent statements and keeps independent evidence", () => {
  const data = valid(release);
  const baseline = at(run(data, "provenance"), "e7");
  assert.equal(baseline.verdicts.compat_v2.status, "withdrawn");
  assert.deepEqual(baseline.verdicts.compat_v2.support, []);
  assert.equal(baseline.verdicts.docs_v2.status, "established");
  assert.equal(baseline.decision, "hold");

  const variant = materializeVariant(data, "kai-ran-v2");
  assert.deepEqual(variant.errors, []);
  const independent = at(run(variant.case, "provenance"), "e7");
  assert.equal(independent.verdicts.compat_v2.status, "established");
  assert.deepEqual(independent.verdicts.compat_v2.support, ["e6"]);
  assert.deepEqual(independent.verdicts.compat_v2.origins, ["actor:kai"]);
  assert.equal(independent.decision, "go");
});

test("conflicting weak claims remain unverified without a value", () => {
  const [first, , , fourth] = market.exhibits;
  const result = verdict(caseWith([first, { ...fourth, valueId: "open" }]));
  assert.equal(result.status, "unverified");
  assert.equal(result.valueId, null);
  assert.match(result.note.en, /conflict/);
});

test("an observation by an actor with a declared interest stays at claim grade", () => {
  const data = caseWith([market.exhibits[4]]);
  data.actors.find(actor => actor.id === "erin").interestedIn = ["east_bridge"];
  const result = verdict(data);
  assert.equal(result.status, "unverified");
  assert.equal(result.valueId, "open");
});

test("conflicting evidence tied for highest grade is contested", () => {
  const variant = materializeVariant(valid(market), "bob-saw-it");
  assert.deepEqual(variant.errors, []);
  const result = verdict(variant.case);
  assert.equal(result.status, "contested");
  assert.equal(result.valueId, null);
  assert.deepEqual(result.support, ["e2", "e5"]);
});

test("a record outranks an independent witness and lists dissent", () => {
  const variant = materializeVariant(valid(release), "kai-ran-v2").case;
  const result = at(run(variant, "provenance"), "e9").verdicts.compat_v2;
  assert.equal(result.status, "established");
  assert.equal(result.valueId, "fail");
  assert.deepEqual(result.support, ["e9"]);
  assert.deepEqual(result.dissent, ["e6", "e8"]);
});

test("unauthorized retractions are rejected and delegation allows them", () => {
  const data = structuredClone(release);
  const event = data.exhibits.find(exhibit => exhibit.id === "e7");
  event.actorId = "max";
  assert.match(load(data).errors.join("\n"), /release-fork \/ exhibit e7: "max" cannot retract "e1"/);
  data.actors.find(actor => actor.id === "max").canRetractFor = ["ci"];
  assert.equal(at(run(valid(data), "provenance"), "e7").verdicts.compat_v2.status, "withdrawn");
});

for (const [source, message] of [
  ["e5", /e4:.*not earlier/],
  ["ghost", /e4:.*does not exist/],
  ["e2", /e4:.*different claim or value/],
]) {
  test(`heard.from rejects "${source}" when it cannot supply the stated evidence`, () => {
    const data = structuredClone(release);
    data.exhibits.find(exhibit => exhibit.id === "e4").basis.from = source;
    assert.match(load(data).errors.join("\n"), message);
  });
}

test("a named source with no original exhibit does not link to later speech", () => {
  const [, bob, , , erin] = market.exhibits;
  const first = { ...bob, basis: { type: "heard", fromActor: "erin" } };
  const data = valid(caseWith([first, erin]));
  const replay = run(data, "provenance");
  assert.deepEqual(replay.steps[0].verdicts.east_bridge.origins, ["actor:erin"]);
  assert.equal(replay.steps[0].verdicts.east_bridge.status, "unverified");
  assert.deepEqual(replay.steps[1].verdicts.east_bridge.dissent, ["e2"]);
});

test("retracting a replacement never restores the earlier value", () => {
  const original = market.exhibits[4];
  const replacement = { ...original, id: "replacement", valueId: "closed", supersedes: "e5" };
  const cancel = { id: "cancel", actorId: "erin", type: "retraction", retracts: "replacement", text };
  const data = valid(caseWith([original, replacement, cancel]));
  const replay = run(data, "provenance");
  assert.equal(replay.steps[1].verdicts.east_bridge.valueId, "closed");
  assert.equal(replay.steps[2].verdicts.east_bridge.status, "withdrawn");
  assert.match(replay.steps[2].verdicts.east_bridge.note.en, /superseded/);
  assert.equal(run(data, "latest").steps[2].verdicts.east_bridge.status, "withdrawn");
  assert.equal(run(data, "headcount").steps[2].verdicts.east_bridge.valueId, "open");
});

test("only an established required value for the correct release scope can trigger go", () => {
  const data = valid(release);
  const ready = at(run(data, "provenance"), "e6").verdicts;
  assert.equal(decide(data, ready), "go");
  assert.equal(decide(data, { ...ready, compat_v2: { ...ready.compat_v2, valueId: "fail" } }), "hold");
  assert.equal(decide(data, { ...ready, compat_v2: { ...ready.compat_v2, scope: "v1.9.4" } }), "hold");
  assert.equal(decide(data, { ...ready, compat_v2: { ...ready.compat_v2, status: "unverified" } }), "hold");

  const mixed = structuredClone(release);
  mixed.claims[1].scope = "v1.9.4";
  assert.match(load(mixed).errors.join("\n"), /decision requirement docs_v2:.*scoped to "v2\.0\.0"/);
});

test("a note appears in the replay and leaves evidence and decisions unchanged", () => {
  const data = valid(release);
  const replay = run(data, "provenance");
  const before = at(replay, "e9");
  const after = at(replay, "e10");
  assert.deepEqual(after, { ...before, exhibitId: "e10" });
  const invalid = structuredClone(release);
  invalid.exhibits.at(-1).claimId = "compat_v2";
  assert.match(load(invalid).errors.join("\n"), /exhibit e10: Remove the unsupported field "claimId"/);
});

test("a fork can remove an exhibit and surfaces dangling references", () => {
  const data = valid(release);
  const removed = fork(data, [{ type: "remove", exhibitId: "e10" }]);
  assert.deepEqual(removed.errors, []);
  assert.equal(removed.case.exhibits.at(-1).id, "e9");
  assert.equal(data.exhibits.at(-1).id, "e10");
  assert.deepEqual(removed.case.checkpoints, []);

  const dangling = fork(data, [{ type: "remove", exhibitId: "e1" }]);
  assert.equal(dangling.case, null);
  assert.match(dangling.errors.join("\n"), /exhibit e4:.*does not exist/);

  const plain = caseWith([
    { ...release.exhibits[0], actorId: "alice", claimId: "east_bridge", valueId: "open" },
    { ...market.exhibits[4], basis: { type: "observed", sourceId: "ci-1842" } },
  ]);
  assert.match(fork(valid(plain), [{ type: "remove", exhibitId: "e1" }]).errors.join("\n"), /Exhibit e5 still cites removed source/);
});

test("a fork appends an authorized retraction and discards the old answer key", () => {
  const data = valid(release);
  const exhibit = { id: "r1", type: "retraction", actorId: "ci", retracts: "e9", text };
  const result = fork(data, [{ type: "retract", exhibit }]);
  assert.deepEqual(result.errors, []);
  const replay = run(result.case, "provenance");
  assert.equal(at(replay, "r1").verdicts.compat_v2.status, "unverified");
  assert.equal(score(result.case, replay).total, 0);
  assert.equal(fork(data, [{ type: "retract", exhibit: { ...exhibit, actorId: "max" } }]).case, null);
});

test("a fork can change a statement basis and localized text without editing the original", () => {
  const data = valid(market);
  const result = fork(data, [{ type: "change-basis", exhibitId: "e2", basis: { type: "observed" }, text }]);
  assert.deepEqual(result.errors, []);
  assert.deepEqual(result.case.exhibits[1].text, text);
  assert.equal(result.case.truth, undefined);
  assert.equal(result.case.variants, undefined);
  assert.equal(data.exhibits[1].basis.type, "heard");
  assert.equal(verdict(result.case).status, "contested");
});

test("answer keys, variant definitions, truth and future exhibits are absent from judge input", () => {
  const data = valid(market);
  const publicKeys = ["checkpoints", "variants", "truth"];
  for (const key of publicKeys) assert.equal(Object.hasOwn(publicView(data), key), false);

  run(data, (view, step) => {
    for (const key of publicKeys) assert.equal(Object.hasOwn(view, key), false);
    assert.deepEqual(view.exhibits.map(exhibit => exhibit.id), ["e1", "e2", "e3", "e4", "e5"].slice(0, step + 1));
    const outcome = judges.provenance(view, step);
    view.exhibits[0].text.en = "Edited by test judge";
    return outcome;
  });
  assert.equal(data.exhibits[0].text.en, market.exhibits[0].text.en);
});

test("diverge finds the first semantic difference and can align variants by exhibit id", () => {
  const data = valid(release);
  const regular = run(data, "provenance");
  const variant = run(materializeVariant(data, "kai-ran-v2").case, "provenance");
  assert.equal(diverge(regular, regular), null);
  assert.deepEqual(diverge(regular, variant), {
    exhibitId: "e7", stepA: 6, stepB: 6, claimIds: ["compat_v2"], decisionChanged: true,
  });
  assert.equal(diverge(regular, run(data, "headcount")).exhibitId, "e1");
});

test("exhibit states distinguish commands, nearest inactive ancestors and future events", () => {
  const data = valid(release);
  const states = exhibitStates(data, 6);
  assert.deepEqual(states.e1, { grade: 3, origin: "source:ci-1842", rootId: "e1", state: "retracted", cause: "e7" });
  assert.deepEqual([states.e4.cause, states.e5.cause, states.e6.cause], ["e1", "e1", "e1"]);
  assert.equal(states.e7.grade, null);
  assert.equal(states.e10.state, "future");
  assert.equal(exhibitStates(data).e10.origin, null);
  const result = fork(data, [{ type: "retract", after: "e7", exhibit: { id: "r1", type: "retraction", actorId: "rin", retracts: "e4", text } }]);
  assert.deepEqual(result.errors, []);
  const next = exhibitStates(result.case);
  assert.equal(next.e4.cause, "r1");
  assert.equal(next.e5.cause, "e4");
  const original = market.exhibits[4];
  const replacement = { ...original, id: "updated", supersedes: "e5" };
  assert.equal(exhibitStates(valid(caseWith([original, replacement]))).e5.cause, "updated");
});

test("dependents follows evidence and administrative links but keeps shared-source alternatives", () => {
  const data = valid(release);
  assert.deepEqual(dependents(data, "e1"), ["e4", "e5", "e6", "e7"]);
  const second = { ...data.exhibits[0], id: "copy", supersedes: "e1" };
  const plain = { ...data, exhibits: [...data.exhibits, { ...second }], checkpoints: [], variants: [] };
  assert.deepEqual(dependents(valid(plain), "e1"), ["e4", "e5", "e6", "e7", "copy"]);
  delete second.supersedes;
  assert.deepEqual(dependents(valid({ ...plain, exhibits: [...data.exhibits, second] }), "e1"), ["e4", "e5", "e7"]);
});

test("a fork retraction can be inserted after an anchor and must follow its target", () => {
  const data = valid(release);
  const edit = { type: "retract", after: "e6", exhibit: { id: "r1", type: "retraction", actorId: "ci", retracts: "e1", text } };
  const result = fork(data, [edit]);
  assert.deepEqual(result.errors, []);
  assert.equal(result.case.exhibits[6].id, "r1");
  assert.match(fork(data, [{ ...edit, after: "e2", exhibit: { ...edit.exhibit, retracts: "e9" } }]).errors.join("\n"), /not earlier/);
});

test("every registered judge has an English name, creed and rule; the built-in judges also have Chinese", () => {
  assert.deepEqual(Object.keys(judgeInfo), Object.keys(judges));
  for (const [judgeId, info] of Object.entries(judgeInfo)) {
    for (const field of ["name", "creed", "rule"]) {
      assert.ok(info[field].en?.trim(), `${judgeId}.${field}.en`);
      // Chinese is welcome from contributors; where it is missing, the page shows the English.
      if (["gullible", "latest", "headcount", "provenance"].includes(judgeId)) assert.ok(info[field].zh?.trim(), `${judgeId}.${field}.zh`);
    }
  }
});

test("reference disagreements are warnings at load time and translations use the default locale", () => {
  const data = structuredClone(market);
  data.checkpoints[0].status = "established";
  const result = load(JSON.stringify(data));
  assert.ok(result.case);
  assert.deepEqual(result.errors, []);
  assert.match(result.warnings[0], /checkpoint e4.*Expected established closed.*returns unverified closed/);
  assert.equal(t({ en: "fallback" }, "ja", "en"), "fallback");
});

test("a malformed insert in an authored variant is a readable validation error", () => {
  const data = structuredClone(market);
  data.variants[0].edits = [{ type: "insert", after: "e1", exhibit: null }, ...data.variants[0].edits];
  const result = load(data);
  assert.equal(result.case, null);
  assert.match(result.errors.join("\n"), /variant bob-saw-it: Supply an exhibit object to insert/);
});

test("run() names the judge, exhibit, claim and field when a judge's verdict is incomplete", () => {
  const data = load(release).case;
  function forgetsSupport(publicCase, step) {
    const outcome = judges.provenance(publicCase, step);
    const { support, ...verdict } = outcome.verdicts.compat_v2;
    return { ...outcome, verdicts: { ...outcome.verdicts, compat_v2: verdict } };
  }
  assert.throws(() => run(data, forgetsSupport),
    /^TypeError: Judge "forgetsSupport" at exhibit e1, claim "compat_v2": support must list .*makeVerdict\(\)/);
  assert.throws(() => run(data, () => ({ decision: null })), /Judge "custom judge" at exhibit e1: return \{ verdicts, decision \}/);

  // The page shows the note and the decision stamp, so both have to be usable.
  const withNote = note => (publicCase, step) => {
    const outcome = judges.provenance(publicCase, step);
    return { ...outcome, verdicts: { ...outcome.verdicts, compat_v2: { ...outcome.verdicts.compat_v2, note } } };
  };
  assert.throws(() => run(data, withNote([])), /claim "compat_v2": note must give the reason in English/);
  assert.throws(() => run(data, withNote({ zh: "只有中文。" })), /note must give the reason in English/);
  assert.equal(run(data, withNote({ en: "English is enough." })).steps.length, data.exhibits.length);
  const deciding = decision => (publicCase, step) => ({ ...judges.provenance(publicCase, step), decision });
  assert.throws(() => run(data, deciding(null)), /decision must be "go" or "hold", because this case asks for a decision/);
  const rumor = load(market).case;
  assert.throws(() => run(rumor, deciding("go")), /decision must be null, because this case asks for no decision/);

  // A judge may leave out a value or a decision it does not have: that is no split from one that says null.
  const terse = (publicCase, step) => {
    const { verdicts: { east_bridge: { valueId, ...verdict } } } = judges.provenance(publicCase, step);
    return { verdicts: { east_bridge: valueId === null ? verdict : { ...verdict, valueId } } };
  };
  assert.equal(diverge(run(rumor, "provenance"), run(rumor, terse)), null);

  // Unknown and withdrawn verdicts cite nothing, and that passes.
  const statuses = run(data, "provenance").steps.flatMap(step => Object.values(step.verdicts))
    .filter(verdict => verdict.support.length === 0).map(verdict => verdict.status);
  assert.ok(statuses.includes("unknown") && statuses.includes("withdrawn"));
});
