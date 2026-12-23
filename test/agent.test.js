import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import manifest from "../agent-manifest.json" with { type: "json" };
import market from "../cases/market-rumor/case.json" with { type: "json" };
import release from "../cases/release-fork/case.json" with { type: "json" };
import retracted from "../cases/retracted-paper/case.json" with { type: "json" };
import { caseRecord, courtState, planOpenCase, planReplay, planWhatIf, replayDigest } from "../src/agent/court.js";
import { toolSpecs } from "../src/agent/tools.js";
import { weighEvidence } from "../src/agent/weigh.js";
import { judges, load, run, score } from "../src/engine/index.js";
import { App } from "../src/ui/app.js";
import { buildReplay, timeline } from "../src/ui/model.js";
import { parseRoute } from "../src/ui/router.js";

// The court clerk's own logic: what its tools read, the checks its changes pass, and the words the model sees. These
// tests need no browser, no assistant runtime and no AI provider.
const cases = [release, market, retracted].map(data => load(data).case);
const [releaseCase, marketCase] = cases;

// The open case as the case view's control.state() gives it.
function replayAt(original, { variant = null, left = "headcount", right = "provenance", exhibit = 1 } = {}) {
  const selected = timeline(original, variant);
  const model = buildReplay(selected.case, { left, right, reference: selected.id ? original : undefined });
  return { original, model, caseData: selected.case, timeline: selected.id, left, right, step: exhibit - 1, edits: 0, changed: [] };
}

const verdicts = result => Object.fromEntries(result.judges.map(judge => [judge.judge, [judge.verdict, judge.answer]]));

test("weigh_evidence counts the sources behind repeated reports, not the repeats", () => {
  const result = weighEvidence({ question: "When is the launch?", reports: [
    { source: "Ana", answer: "Friday", basis: "observed" },
    { source: "Bo", answer: "Friday", basis: "heard", from: "Ana" },
    { source: "Cy", answer: " friday ", basis: "heard", from: "ana" },
    { source: "Release calendar", answer: "Monday", basis: "record" },
  ] });
  assert.equal(result.ok, true);
  assert.equal(result.independentSources, 2);
  assert.deepEqual(result.answers.map(item => [item.answer, item.reports, item.independentSources, item.strongest]),
    [["Friday", 3, 1, "firsthand"], ["Monday", 1, 1, "record"]]);
  assert.deepEqual(result.reports.map(item => item.tracesTo), ["Ana", "Ana", "Ana", "Release calendar"]);
  assert.deepEqual(result.judges.map(judge => judge.judge), ["provenance", "headcount", "latest", "gullible"]);
  assert.deepEqual(verdicts(result).provenance, ["established", "Monday"]);
  assert.deepEqual(verdicts(result).headcount, ["established", "Friday"]);
});

test("reports heard from a source with no report of its own share that source", () => {
  const result = weighEvidence({ question: "When is the launch?", reports: [
    { source: "Ana", answer: "Monday", basis: "observed" },
    { source: "Bo", answer: "Friday", basis: "heard", from: "Dee" },
    { source: "Cy", answer: "Friday", basis: "heard", from: "Dee" },
  ] });
  assert.equal(result.independentSources, 2);
  assert.deepEqual(result.answers[1], { answer: "Friday", reports: 2, independentSources: 1, sources: ["Dee"], strongest: "claim" });
  assert.deepEqual(verdicts(result).provenance, ["established", "Monday"]);
  assert.deepEqual(verdicts(result).headcount, ["established", "Friday"]);
});

test("a withdrawn report takes the reports that repeat it with it, for the provenance judge only", () => {
  const result = weighEvidence({ question: "When is the launch?", reports: [
    { source: "Ana", answer: "Friday", basis: "observed", withdrawn: true },
    { source: "Bo", answer: "Friday", basis: "heard", from: "Ana" },
    { source: "Cy", answer: "Friday", basis: "heard", from: "Ana" },
  ] });
  assert.equal(result.independentSources, 0);
  assert.deepEqual(result.reports.map(item => item.standing), ["withdrawn", "its source was withdrawn", "its source was withdrawn"]);
  assert.deepEqual(verdicts(result).provenance, ["withdrawn", null]);
  assert.deepEqual(verdicts(result).headcount, ["established", "Friday"]);
});

test("a report read in a record leans on that record, and an interested witness only makes a claim", () => {
  const read = weighEvidence({ question: "Is the service up?", reports: [
    { source: "Status page", answer: "Up", basis: "record", withdrawn: true },
    { source: "Kim", answer: "Up", basis: "read", from: "status page" },
  ] });
  assert.equal(read.reports[1].tracesTo, "Status page");
  assert.equal(read.reports[1].standing, "its source was withdrawn");

  const interested = weighEvidence({ question: "Is the part safe?", reports: [
    { source: "Vendor", answer: "Safe", basis: "observed", interested: true },
  ] });
  assert.equal(interested.reports[0].grade, "claim");
  assert.deepEqual(verdicts(interested).provenance, ["unverified", "Safe"]);
});

test("the count is the same whichever report is listed first", () => {
  const calendar = { source: "Ana", answer: "Friday", basis: "read", from: "the release calendar" };
  const chain = [calendar, { source: "Bo", answer: "Friday", basis: "heard", from: "Ana" }, { source: "Cy", answer: "Friday", basis: "heard", from: "Bo" }];
  for (const order of [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]]) {
    const reports = order.map(index => chain[index]);
    const result = weighEvidence({ question: "When is the launch?", reports });
    assert.equal(result.independentSources, 1, order.join());
    // The rows keep the caller's numbers and order, whatever order the reports were weighed in.
    assert.deepEqual(result.reports.map(row => [row.report, row.source, row.tracesTo]),
      reports.map((report, index) => [index + 1, report.source, "the release calendar"]), order.join());
    assert.deepEqual(verdicts(result).provenance, ["established", "Friday"], order.join());

    const taken = weighEvidence({ question: "When is the launch?", reports: reports.map(report => ({ ...report, withdrawn: report === calendar })) });
    assert.equal(taken.independentSources, 0, "a withdrawal reaches every report that passes it on: " + order.join());
    assert.deepEqual(verdicts(taken).provenance, ["withdrawn", null], order.join());
  }

  // Moving a report behind its source leaves the most recent answer as it was.
  const latest = weighEvidence({ question: "When is the launch?", reports: [
    { source: "Bo", answer: "Friday", basis: "heard", from: "Ana" },
    { source: "Ana", answer: "Friday", basis: "observed" },
    { source: "Cy", answer: "Monday", basis: "observed" },
  ] });
  assert.deepEqual(verdicts(latest).latest, ["established", "Monday"]);
  assert.deepEqual(verdicts(latest).gullible, ["established", "Monday"]);
});

test("reports that only cite each other count as one source", () => {
  const cites = (source, from) => ({ source, answer: "Friday", basis: "heard", from });
  const pair = weighEvidence({ question: "When?", reports: [cites("Bo", "Ana"), cites("Ana", "Bo")] });
  assert.equal(pair.independentSources, 1);
  assert.deepEqual(verdicts(pair).provenance, ["unverified", "Friday"]);
  // Dee passes on a circle without being part of it.
  const circle = weighEvidence({ question: "When?", reports: [cites("Dee", "Ana"), cites("Ana", "Bo"), cites("Bo", "Cy"), cites("Cy", "Ana")] });
  assert.equal(circle.independentSources, 1);
});

test("one source stays one however the reports name it", () => {
  const count = (...reports) => weighEvidence({ question: "When?", reports: reports.map(report => ({ answer: "Friday", ...report })) }).independentSources;
  const read = { source: "Ana", basis: "read", from: "the rules" };
  assert.equal(count(read, { source: "Bo", basis: "heard", from: "the rules" }), 1, "heard from what another read");
  assert.equal(count(read, { source: "Bo", basis: "read", from: "Rules" }), 1, "case and a leading \"the\"");
  assert.equal(count(read, { source: "Bo", basis: "read", from: "Ana" }), 1, "read what another listed source wrote");
  assert.equal(count({ source: "Ana", basis: "observed" }, { source: "Bo", basis: "read", from: "Ana" }), 1, "read a witness's words");
  assert.equal(count({ source: "Rules", basis: "record" }, { source: "Bo", basis: "observed", from: "the rules" }), 1, "saw it in a record");
  assert.equal(count(read, { source: "Contest page", basis: "record", from: "the rules" }), 1, "a page that copies the rules");
  assert.equal(count({ source: "Ana", basis: "observed", from: "Ana" }, { source: "Bo", basis: "observed" }), 2, "naming oneself adds nothing");
  assert.equal(count(read, { source: "Bo", basis: "read", from: "the co-host's page" }), 2, "two records are two sources");

  // A report that misquotes its source still traces back to it, and so does one that repeats an answer the source dropped.
  assert.equal(count({ source: "Calendar", answer: "Monday", basis: "record" }, { source: "Bo", basis: "heard", from: "the calendar" }), 1);
  const changed = weighEvidence({ question: "When?", reports: [
    { source: "Ana", answer: "Friday", basis: "read", from: "the calendar" },
    { source: "Ana", answer: "Monday", basis: "read", from: "the update" },
    { source: "Bo", answer: "Friday", basis: "heard", from: "Ana" },
  ] });
  assert.deepEqual(changed.reports.map(row => row.tracesTo), ["the calendar", "the update", "the calendar"]);
});

test("reading a site that gave no source does not make its answer firsthand", () => {
  const result = weighEvidence({ question: "When?", reports: [
    { source: "Rumor site", answer: "Friday", basis: "unstated" },
    { source: "Bo", answer: "Friday", basis: "read", from: "Rumor site" },
  ] });
  assert.deepEqual(result.reports.map(row => row.grade), ["claim", "claim"]);
  assert.deepEqual(verdicts(result).provenance, ["unverified", "Friday"]);
});

test("weigh_evidence refuses an incomplete report and names the field", () => {
  const report = { source: "Bo", answer: "Friday", basis: "observed" };
  const refusals = [
    [{ question: " ", reports: [report] }, "question"],
    [{ question: "When?", reports: [] }, "reports"],
    [{ question: "When?", reports: Array(13).fill(report) }, "reports"],
    [{ question: "When?", reports: [{ ...report, source: " " }] }, "source"],
    [{ question: "When?", reports: [{ ...report, basis: "rumor" }] }, "basis"],
    [{ question: "When?", reports: [{ ...report, basis: "heard" }] }, "from"],
    [{ question: "When?", reports: [{ ...report, basis: "read" }] }, "from"],
    [{ question: "When?", reports: [{ ...report, basis: "heard", from: "bo" }] }, "from"],
  ];
  for (const [input, field] of refusals) {
    const result = weighEvidence(input);
    assert.equal(result.ok, false, JSON.stringify(input));
    assert.equal(result.field, field);
    assert.ok(result.reason.length > 10);
  }
});

test("read_case numbers exhibits as the page does and scores each judge with the engine", () => {
  const record = caseRecord(releaseCase);
  assert.deepEqual(record.exhibits.map(item => item.number), releaseCase.exhibits.map((exhibit, index) => index + 1));
  assert.equal(record.exhibits[0].standing, "withdrawn");
  assert.equal(record.exhibits[3].basis, "heard it from #1");
  assert.equal(record.exhibits[3].tracesTo, "record ci-1842");
  assert.equal(record.exhibits[3].interested, true);
  assert.equal(record.exhibits[3].standing, "its source was withdrawn or replaced");
  assert.equal(record.exhibits[6].withdraws, "#1");
  assert.equal(record.answerKey.length, releaseCase.checkpoints.length);
  for (const judge of record.judges) {
    const result = score(releaseCase, run(releaseCase, judge.id));
    assert.deepEqual([judge.correct, judge.of], [result.correct, result.total], judge.id);
    assert.equal(judge.firstMistake?.after ?? null, judge.id === "provenance" ? null : "#7", judge.id);
    assert.ok(judge.verdictChanges.length > 0);
  }

  const variant = caseRecord(releaseCase, { timeline: "kai-ran-v2", locale: "zh" });
  assert.equal(variant.timeline.id, "kai-ran-v2");
  assert.match(variant.title, /\p{Script=Han}/u);
  assert.equal(caseRecord(releaseCase, { timeline: "nope" }).field, "timeline");
});

test("the court state lists the cases and judges, and says when the library is still loading", () => {
  assert.deepEqual(courtState({ cases: undefined, page: "home", locale: "en" }), { page: "loading", language: "en" });
  const state = courtState({ cases, page: "docket", locale: "zh" });
  assert.deepEqual(state.cases.map(item => item.id), ["release-fork", "market-rumor", "retracted-paper"]);
  assert.deepEqual(state.judges.map(item => item.id).sort(), Object.keys(judges).sort());
  assert.ok(state.cases.every(item => item.timelines[0] === "original" && item.timelines.length > 1));
  assert.equal(state.openCase, null);
  assert.match(state.links.contribute, /CONTRIBUTING/);
  // The partner rules tell the clerk to give each partner site's link from this read.
  assert.deepEqual(state.partnerSites, [
    { name: "Deadline Desk", link: "https://deadline-desk-agent.pages.dev/" },
    { name: "Spare Hours", link: "https://spare-hours-agent.pages.dev/" },
  ]);
  // Only the AI map has two sites to compare, and none are picked while it loads. Only the count page has the counter.
  assert.ok(!("comparedSites" in state) && !("sourceCounter" in state));
  assert.deepEqual(courtState({ cases, page: "count", locale: "en", counter: { example: true } }).sourceCounter, { example: true });
  assert.equal(courtState({ cases, page: "web", locale: "en" }).comparedSites, null);
  assert.deepEqual(courtState({ cases, page: "web", locale: "en", comparison: { linked: true } }).comparedSites, { linked: true });
});

test("the open case shows the exhibit on screen, both judges there and where they first split", () => {
  const digest = replayDigest(replayAt(releaseCase, { exhibit: 7 }), "en");
  assert.equal(digest.shown.number, 7);
  assert.equal(digest.shown.kind, "retraction");
  // The Headcount waits for a second vote, so it splits from the Provenance at the first record. The Latest goes
  // along until the retraction.
  assert.equal(digest.firstSplit, "#1");
  assert.equal(replayDigest(replayAt(releaseCase, { left: "latest", exhibit: 7 }), "en").firstSplit, "#7");
  assert.deepEqual([digest.left.id, digest.left.firstMistake], ["headcount", "#7"]);
  assert.deepEqual([digest.right.id, digest.right.firstMistake], ["provenance", null]);
  assert.equal(digest.hasAnswerKey, true);
  assert.ok(digest.answerKeyHere.length > 0);
  for (const point of digest.answerKeyHere) assert.equal(point.rightCorrect, true);
  assert.ok(digest.answerKeyHere.some(point => point.leftCorrect === false));
});

test("opening a case checks the case, timeline, exhibit and judges before the page changes", () => {
  const refusals = [
    [{ caseId: "nope" }, "caseId"],
    [{ caseId: "release-fork", timeline: "nope" }, "timeline"],
    [{ caseId: "release-fork", exhibit: 0 }, "exhibit"],
    [{ caseId: "release-fork", exhibit: releaseCase.exhibits.length + 1 }, "exhibit"],
    [{ caseId: "release-fork", left: "oracle" }, "left"],
  ];
  for (const [args, field] of refusals) assert.equal(planOpenCase(cases, args).field, field, JSON.stringify(args));

  const plan = planOpenCase(cases, { caseId: "release-fork", timeline: "kai-ran-v2", exhibit: 2, left: "latest" });
  const variant = timeline(releaseCase, "kai-ran-v2").case;
  assert.deepEqual(parseRoute(plan.href), {
    page: "case", id: "release-fork", step: variant.exhibits[1].id, variant: "kai-ran-v2", left: "latest", right: null,
  });
});

test("replay and what-if changes need an open case and offer only what the page's what-if menu offers", () => {
  const replay = replayAt(releaseCase);
  assert.equal(planReplay(null, { exhibit: 1 }).ok, false);
  assert.equal(planReplay(replay, {}).ok, false);
  assert.equal(planReplay(replay, { exhibit: 11 }).field, "exhibit");
  assert.deepEqual(planReplay(replay, { right: "latest" }), { ok: true, step: undefined, sides: { right: "latest" } });
  assert.deepEqual(planReplay(replay, { exhibit: 3 }), { ok: true, step: 2, sides: {} });

  assert.equal(planWhatIf(null, { exhibit: 1, change: "remove" }).ok, false);
  // #10 is a note: it can only be removed. #3 is already a firsthand statement.
  assert.equal(planWhatIf(replay, { exhibit: 10, change: "retract" }).field, "change");
  assert.equal(planWhatIf(replay, { exhibit: 3, change: "observed" }).field, "change");
  assert.deepEqual(planWhatIf(replay, { exhibit: 7, change: "remove" }), { ok: true, exhibitId: "e7", action: "remove", basis: undefined });
  assert.deepEqual(planWhatIf(replay, { exhibit: 4, change: "self" }), { ok: true, exhibitId: "e4", action: "change-basis", basis: "self" });
});

test("the clerk's tools match the manifest and the network, with schema words the runtime accepts", async () => {
  const specs = toolSpecs(cases.map(item => item.id));
  assert.deepEqual(Object.keys(specs), manifest.actions.agentTools);
  const hocon = await readFile(new URL("../memory_court.hocon", import.meta.url), "utf8");
  // The agents in the HOCON call every action in the manifest, and no other.
  const named = new Set([...hocon.matchAll(/"website_([a-z_]+)"/g)].map(match => match[1]));
  assert.deepEqual([...named].sort(), [...manifest.actions.agentTools].sort());
  const network = manifest.networks[0];
  assert.deepEqual(JSON.parse(/"sample_queries":\s*(\[[^\]]*\])/.exec(hocon)[1]), network.sample_queries);
  assert.equal(/"description":\s*("[^"]*")/.exec(hocon)[1], JSON.stringify(network.description));

  // runtime/actions.js accepts only these words, at most 8 levels deep.
  const allowed = new Set(["type", "properties", "required", "additionalProperties", "items", "enum", "minimum", "maximum",
    "minLength", "maxLength", "minItems", "maxItems", "format", "title", "description", "default"]);
  const check = (schema, depth, path) => {
    assert.ok(depth <= 8, path);
    for (const [key, value] of Object.entries(schema)) {
      assert.ok(allowed.has(key) || key.startsWith("x-"), path + "." + key);
      if (key === "additionalProperties") assert.equal(value, false, path);
      if (key === "enum") assert.ok(value.length > 0, path);
    }
    for (const [name, child] of Object.entries(schema.properties ?? {})) check(child, depth + 1, path + "." + name);
    if (schema.items) check(schema.items, depth + 1, path + "[]");
  };
  for (const spec of Object.values(specs)) {
    assert.ok(["read", "write"].includes(spec.effect), spec.name);
    assert.equal(spec.inputSchema.type, "object");
    check(spec.inputSchema, 1, spec.name);
  }
});

test("the page's actions wrap App.page, local to this page", async () => {
  const calls = [];
  const methods = ["getState", "readCase", "weighEvidence", "checkSharedSource", "openCase", "setReplay", "whatIf", "resetWhatIfs", "showPage"];
  App.page = {
    ready: Promise.resolve(),
    caseIds: () => ["release-fork"],
    ...Object.fromEntries(methods.map(name => [name, args => {
      calls.push([name, args]);
      return { ok: true };
    }])),
  };
  const { registerActions } = await import("../site-actions.js");
  const registered = [];
  await registerActions({ register: definition => registered.push(definition) });
  assert.deepEqual(registered.map(item => item.name), manifest.actions.agentTools);
  for (const [index, definition] of registered.entries()) {
    assert.equal(definition.availability, undefined, definition.name);
    assert.deepEqual(await definition.execute({ probe: index }), { ok: true });
    assert.deepEqual(calls.at(-1), [methods[index], { probe: index }]);
  }
  // The page's own weighing draws in the counter, so unlike the one other sites get, it is a change.
  const weigh = registered.find(item => item.name === "weigh_evidence");
  assert.equal(weigh.effect, "write");
  assert.ok(!weigh.description.includes("Changes nothing"));
  const open = registered.find(item => item.name === "open_case");
  assert.deepEqual(open.inputSchema.properties.caseId.enum, ["release-fork"]);
});

test("other agent sites get three reads, open to every site, that answer as the page's own", async () => {
  const fetch = globalThis.fetch;
  globalThis.fetch = async url => new Response(await readFile(url));
  try {
    const { registerActions } = await import("../bridge/bridge-actions.js");
    const shared = [];
    await registerActions({ register: definition => shared.push(definition) });
    assert.deepEqual(shared.map(item => item.name), ["read_case", "weigh_evidence", "check_shared_source"]);
    // The bridge loads the shipped library, so its case list is the index's.
    const index = JSON.parse(await readFile(new URL("../cases/index.json", import.meta.url), "utf8"));
    const specs = toolSpecs(index.map(entry => entry.id));
    for (const definition of shared) {
      assert.deepEqual([definition.effect, definition.availability, definition.callerOrigins], ["read", "bridge", ["*"]]);
      assert.deepEqual(definition.inputSchema, specs[definition.name].inputSchema);
    }
    assert.deepEqual(await shared[0].execute({ caseId: "market-rumor" }), caseRecord(marketCase));
    assert.equal((await shared[0].execute({ caseId: "nope" })).field, "caseId");
    assert.equal((await shared[1].execute({ question: "When?", reports: [{ source: "Ana", answer: "Friday", basis: "observed" }] })).ok, true);
    assert.equal((await shared[2].execute({ site: "Spare Hours", other: "Deadline Desk" })).finding, "Spare Hours can ask Deadline Desk.");
  } finally {
    globalThis.fetch = fetch;
  }
});

test("when the case files cannot be read, the shared reads that need none still answer", async () => {
  const fetch = globalThis.fetch;
  globalThis.fetch = async () => new Response("", { status: 503 });
  try {
    const { registerActions } = await import("../bridge/bridge-actions.js");
    const shared = {};
    await registerActions({ register: definition => { shared[definition.name] = definition; } });
    const refused = await shared.read_case.execute({ caseId: "market-rumor" });
    assert.equal(refused.ok, false);
    assert.match(refused.reason, /could not be read/);
    assert.equal((await shared.weigh_evidence.execute({ question: "When?", reports: [{ source: "Ana", answer: "Friday", basis: "observed" }] })).ok, true);
  } finally {
    globalThis.fetch = fetch;
  }
});

test("the clerk greets and reports its status in each of the page's languages", async () => {
  const { AssistantMount } = await import("../site.js");
  assert.deepEqual(Object.keys(AssistantMount.TEXT.zh), Object.keys(AssistantMount.TEXT.en));
  for (const text of Object.values(AssistantMount.TEXT)) {
    for (const value of Object.values(text)) assert.ok(value.trim().length > 5);
  }
});
