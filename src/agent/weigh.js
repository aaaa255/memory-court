import { judgeInfo, judges, run, t } from "../engine/index.js";
import { GRADE } from "../engine/model.js";
import { analyze } from "../engine/provenance.js";
import { validateCase } from "../engine/schema.js";

/* Weighs reports that a visitor, or another site's agent, describes in words: it turns them into a one-question
   case and lets the court's own judges rule on it. It counts where each report came from. It cannot tell whether a
   report is true. */

export const BASES = Object.freeze(["record", "observed", "read", "heard", "self", "unstated"]);
export const MAX_REPORTS = 12;
// The order in which the result lists the judges: the court's own method first.
const ORDER = ["provenance", "headcount", "latest", "gullible"];
const GRADES = { [GRADE.RECORD]: "record", [GRADE.WITNESS]: "firsthand", [GRADE.CLAIM]: "claim" };

const clean = value => String(value ?? "").trim().replace(/\s+/g, " ");
const same = value => clean(value).toLowerCase();
const refuse = (reason, field) => ({ ok: false, reason, field });

/**
 * @param {{question: string, reports: {source: string, answer: string, basis: string, from?: string,
 *   interested?: boolean, withdrawn?: boolean}[]}} input Reports in the order they were made.
 */
export function weighEvidence({ question, reports } = {}) {
  question = clean(question);
  if (!question) return refuse("Say what the reports are about, such as \"When is the launch?\"", "question");
  if (!Array.isArray(reports) || reports.length === 0) return refuse("Give at least one report.", "reports");
  if (reports.length > MAX_REPORTS) return refuse(`Give at most ${MAX_REPORTS} reports.`, "reports");

  const actors = new Map();
  const sources = new Map();
  const values = new Map();
  const exhibits = [];
  const withdrawals = [];
  // The latest report by each source, so "heard it from Ana" can point at what Ana said.
  const latest = new Map();
  const actorFor = (name, kind) => {
    if (!actors.has(same(name))) actors.set(same(name), { id: "a" + (actors.size + 1), kind, name: { en: clean(name) } });
    return actors.get(same(name));
  };
  const sourceFor = name => {
    if (!sources.has(same(name))) sources.set(same(name), { id: "s" + (sources.size + 1), name: clean(name) });
    return sources.get(same(name)).id;
  };
  const valueFor = answer => {
    if (!values.has(same(answer))) values.set(same(answer), { id: "v" + (values.size + 1), label: { en: clean(answer) } });
    return values.get(same(answer)).id;
  };

  for (const [index, report] of reports.entries()) {
    const number = index + 1;
    const source = clean(report?.source);
    const answer = clean(report?.answer);
    const from = clean(report?.from);
    if (!source) return refuse(`Report ${number} needs a source: who or what said it.`, "source");
    if (!answer) return refuse(`Report ${number} needs its answer to the question.`, "answer");
    if (!BASES.includes(report.basis)) return refuse(`Report ${number} needs a basis: one of ${BASES.join(", ")}.`, "basis");
    if (report.basis === "heard" && !from) return refuse(`Report ${number} heard it from someone: give that source's name in from.`, "from");
    if (report.basis === "read" && !from) return refuse(`Report ${number} read it somewhere: give the record's name in from.`, "from");
    if (report.basis === "heard" && same(from) === same(source)) return refuse(`Report ${number} cannot have heard it from ${source}.`, "from");

    const id = "r" + number;
    const valueId = valueFor(answer);
    const actor = actorFor(source, report.basis === "record" ? "system" : "person");
    if (report.interested) actor.interestedIn = ["q"];
    const record = report.basis === "record";
    const exhibit = { id, actorId: actor.id, type: record ? "record" : "statement", text: { en: `${source}: ${answer}` }, claimId: "q", valueId };
    if (record) {
      exhibit.sourceId = sourceFor(source);
    } else if (report.basis === "read") {
      exhibit.basis = { type: "observed", sourceId: sourceFor(from) };
    } else if (report.basis === "heard") {
      const heard = latest.get(same(from));
      exhibit.basis = heard?.valueId === valueId ? { type: "heard", from: heard.id } : { type: "heard", fromActor: actorFor(from, "person").id };
    } else {
      exhibit.basis = { type: report.basis };
    }
    exhibits.push(exhibit);
    latest.set(same(source), exhibit);
    if (report.withdrawn) {
      withdrawals.push({ id: "w" + number, actorId: actor.id, type: "retraction", text: { en: `${source} withdraws report ${number}.` }, retracts: id });
    }
  }

  const caseData = {
    schemaVersion: 1, id: "weighing", defaultLocale: "en", title: { en: question }, summary: { en: question }, tags: [],
    actors: [...actors.values()],
    claims: [{ id: "q", scope: "question", label: { en: question }, values: [...values.values()] }],
    exhibits: [...exhibits, ...withdrawals],
    checkpoints: [],
  };
  const errors = validateCase(caseData);
  if (errors.length) return refuse(errors.join(" "));

  const step = caseData.exhibits.length - 1;
  const { facts } = analyze(caseData, step);
  const names = new Map([...actors.values()].map(actor => [actor.id, actor.name.en]));
  const recordNames = new Map([...sources.values()].map(item => [item.id, item.name]));
  const origin = id => {
    const [kind, key] = facts.get(id).origin.split(/:(.*)/s);
    return kind === "source" ? recordNames.get(key) : names.get(key);
  };
  const label = valueId => caseData.claims[0].values.find(value => value.id === valueId)?.label.en ?? null;

  const weighed = exhibits.map((exhibit, index) => {
    const fact = facts.get(exhibit.id);
    const row = { report: index + 1, source: names.get(exhibit.actorId), answer: label(exhibit.valueId), grade: GRADES[fact.grade], tracesTo: origin(exhibit.id) };
    if (fact.invalid) row.standing = fact.direct ? "withdrawn" : "its source was withdrawn";
    return row;
  });
  const active = exhibits.filter(exhibit => !facts.get(exhibit.id).invalid);
  const answers = caseData.claims[0].values.map(value => {
    const backing = active.filter(exhibit => exhibit.valueId === value.id);
    return {
      answer: value.label.en,
      reports: backing.length,
      independentSources: new Set(backing.map(exhibit => facts.get(exhibit.id).origin)).size,
      sources: [...new Set(backing.map(exhibit => origin(exhibit.id)))],
      strongest: backing.length ? GRADES[Math.max(...backing.map(exhibit => facts.get(exhibit.id).grade))] : null,
    };
  });

  return {
    ok: true,
    question,
    reports: weighed,
    independentSources: new Set(active.map(exhibit => facts.get(exhibit.id).origin)).size,
    answers,
    judges: ORDER.filter(id => Object.hasOwn(judges, id)).map(id => {
      const verdict = run(caseData, id).steps[step].verdicts.q;
      return {
        judge: id,
        name: t(judgeInfo[id].name, "en"),
        verdict: verdict.status,
        answer: label(verdict.valueId),
        reports: verdict.mentionCount,
        independentSources: verdict.origins.length,
        reason: verdict.note.en,
      };
    }),
    limits: "This counts where each report came from and how its source knows. It does not check whether any report is true.",
  };
}
