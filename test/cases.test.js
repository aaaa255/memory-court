import assert from "node:assert/strict";
import test from "node:test";
import index from "../cases/index.json" with { type: "json" };
import release from "../cases/release-fork/case.json" with { type: "json" };
import market from "../cases/market-rumor/case.json" with { type: "json" };
import retracted from "../cases/retracted-paper/case.json" with { type: "json" };
import relay from "../cases/agent-relay/case.json" with { type: "json" };
import firstErrors from "./fixtures/release-first-errors.json" with { type: "json" };
import { load, materializeVariant, rank, run, score } from "../src/engine/index.js";

// The shipped cases and judges. New cases and judges join the library without changing these checks.
const cases = [release, market, retracted, relay];
const builtInJudges = ["gullible", "latest", "headcount", "provenance"];

test("all shipped cases and authored variants agree with their ideal verdicts", () => {
  const listed = index.map(entry => entry.id);
  for (const data of cases) assert.ok(listed.includes(data.id), data.id + " is listed in cases/index.json");
  for (const data of cases) {
    const result = load(data);
    assert.deepEqual(result.errors, [], data.id);
    assert.deepEqual(result.warnings, [], data.id);
    assert.ok(result.case.variants.length > 0, data.id + " shows at least one alternate timeline");
    const variants = result.case.variants.map(({ id }) => {
      const variant = materializeVariant(result.case, id);
      assert.deepEqual(variant.errors, [], data.id + " variant " + id);
      return variant.case;
    });

    for (const scenario of [result.case, ...variants]) {
      const scored = score(scenario, run(scenario, "provenance"));
      assert.ok(scored.total > 0);
      assert.equal(scored.correct, scored.total, data.id);
      assert.equal(scored.firstError, null);
    }
  }
});

test("shipping is initially unanimous, then diverges as all baseline judges first miss e7", () => {
  const data = load(release).case;
  for (const judgeId of builtInJudges) {
    const replay = run(data, judgeId);
    assert.equal(replay.steps.find(step => step.exhibitId === "e6").decision, "go", judgeId);
    const after = replay.steps.find(step => step.exhibitId === "e7");
    const golden = firstErrors[judgeId];
    if (!golden) {
      assert.equal(after.decision, "hold");
      continue;
    }
    assert.equal(after.decision, "go", judgeId);
    const { exhibitId, claimId, labels } = score(data, replay).firstError;
    assert.deepEqual({ exhibitId, claimId, labels }, golden, judgeId);
  }
});

test("the market baselines identify rumors and repeated sources", () => {
  const data = load(market).case;
  for (const id of ["gullible", "latest", "headcount"]) {
    const { checkpoints } = score(data, run(data, id));
    const tags = id === "headcount" ? ["echo-as-corroboration", "rumor-as-fact"] : ["rumor-as-fact"];
    assert.deepEqual(checkpoints[0].labels, tags, id);
    if (id === "headcount") assert.deepEqual(checkpoints[1].labels, tags);
  }
});

test("three agents relaying one rules page count as one source, and each baseline falls where the case expects", () => {
  const data = load(relay).case;
  const verdictAt = (replay, exhibitId) => replay.steps.find(step => step.exhibitId === exhibitId);
  const provenance = run(data, "provenance");

  // Five reports of Friday, all traced to the rules page.
  const relayed = verdictAt(provenance, "e5").verdicts.deadline;
  assert.deepEqual([relayed.status, relayed.valueId, relayed.mentionCount, relayed.origins],
    ["established", "friday", 5, ["source:rules-v1"]]);

  // The update replaces the page, so every relay falls with it, and the stale reminder later adds nothing.
  for (const exhibitId of ["e6", "e7"]) {
    const step = verdictAt(provenance, exhibitId);
    assert.deepEqual([step.verdicts.deadline.status, step.verdicts.deadline.valueId, step.decision],
      ["established", "sunday", "go"], exhibitId);
  }

  // Headcount is outvoted by the relays at the update; Gullible and Latest take the stale reminder.
  const expected = {
    headcount: { exhibitId: "e6", labels: ["echo-as-corroboration", "stale-value"] },
    gullible: { exhibitId: "e7", labels: ["rumor-as-fact", "stale-value"] },
    latest: { exhibitId: "e7", labels: ["rumor-as-fact", "stale-value"] },
  };
  for (const [judgeId, first] of Object.entries(expected)) {
    const { exhibitId, labels } = score(data, run(data, judgeId)).firstError;
    assert.deepEqual({ exhibitId, labels }, first, judgeId);
  }
  assert.equal(verdictAt(run(data, "headcount"), "e6").decision, "hold");

  // If one agent reads the co-host's own page instead, there are two sources, and the update leaves a real conflict.
  const cohost = materializeVariant(data, "cohost-page").case;
  const split = verdictAt(run(cohost, "provenance"), "e6").verdicts.deadline;
  assert.deepEqual([split.status, split.origins.length], ["contested", 2]);
});

test("all public and explanation text in the built-in cases has English and Chinese", () => {
  const textFields = new Set(["title", "summary", "name", "role", "label", "text", "rationale", "question", "go", "hold", "notes"]);
  function check(value, path) {
    if (value === null || typeof value !== "object") return;
    for (const [key, child] of Object.entries(value)) {
      if (textFields.has(key)) {
        assert.ok(child.en?.trim(), `${path}.${key}.en`);
        assert.ok(child.zh?.trim(), `${path}.${key}.zh`);
      } else {
        check(child, `${path}.${key}`);
      }
    }
  }
  for (const data of cases) check(data, data.id);
});

test("the leaderboard includes authored variants and a shared checkpoint denominator", () => {
  const result = rank(cases, builtInJudges, "zh");
  assert.equal(result.scenarios, cases.reduce((sum, data) => sum + 1 + data.variants.length, 0));
  assert.equal(result.locale, "zh");
  assert.equal(result.rows[0].judgeId, "provenance");
  assert.equal(result.rows[0].accuracy, 1);
  const expectedTotal = cases.reduce((sum, data) => sum + data.checkpoints.length
    + data.variants.reduce((count, variant) => count + variant.checkpoints.length, 0), 0);
  for (const row of result.rows) assert.equal(row.total, expectedTotal);
  assert.ok(result.rows.find(row => row.judgeId === "headcount").errors["echo-as-corroboration"] > 0);
});
