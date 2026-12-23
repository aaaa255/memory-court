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
const same = value => clean(value).normalize("NFKC").toLowerCase();
/** What two spellings of one name share: "The rules" and "rules" are one source. */
export const nameKey = value => same(value).replace(/^the (?=\S)/, "");
const refuse = (reason, field) => ({ ok: false, reason, field });

/** The reports as items, each with its source and answer as they were first written, or the reason to refuse them. */
function readReports(reports) {
  const values = new Map();
  const names = new Map();
  const first = (known, key, make) => {
    if (!known.has(key)) known.set(key, make());
    return known.get(key);
  };
  const nameFor = name => first(names, nameKey(name), () => name);
  const items = [];
  for (const [index, report] of reports.entries()) {
    const number = index + 1;
    const source = clean(report?.source);
    const answer = clean(report?.answer);
    const basis = report?.basis;
    let from = clean(report?.from);
    if (!source) return { refusal: refuse(`Report ${number} needs a source: who or what said it.`, "source") };
    if (!answer) return { refusal: refuse(`Report ${number} needs its answer to the question.`, "answer") };
    if (!BASES.includes(basis)) return { refusal: refuse(`Report ${number} needs a basis: one of ${BASES.join(", ")}.`, "basis") };
    if (basis === "heard" && !from) return { refusal: refuse(`Report ${number} heard it from someone: give that source's name in from.`, "from") };
    if (basis === "read" && !from) return { refusal: refuse(`Report ${number} read it somewhere: give the record's name in from.`, "from") };
    if (nameKey(from) === nameKey(source)) {
      if (basis === "heard") return { refusal: refuse(`Report ${number} cannot have heard it from ${source}.`, "from") };
      if (basis !== "read") from = "";
    }
    items.push({
      id: "r" + number, number, basis, from, interested: report.interested, withdrawn: report.withdrawn,
      source: nameFor(source),
      value: first(values, same(answer), () => ({ id: "v" + (values.size + 1), label: { en: answer } })),
    });
  }
  for (const item of items) if (item.from) item.from = nameFor(item.from);
  return { items, values: [...values.values()] };
}

const isRecord = item => item.basis === "record" && !item.from;

/* A report that names where it got its answer traces back there, whatever its basis. When that source has reports of
   its own in the list, the report passes on (`cites`) the one with the same answer: the nearest one before it, or else
   the first one after it. Reading a record is firsthand; reading what another source passes on only repeats it. */
function linkReports(items) {
  for (const item of items) {
    if (!item.from) continue;
    const named = item.from === item.source ? [] : items.filter(other => other.source === item.from);
    const told = named.filter(other => other.value === item.value);
    item.cites = told.findLast(other => other.number < item.number) ?? told[0];
    item.reads = ["record", "observed", "read"].includes(item.basis) && named.every(isRecord);
  }
}

/* Every report after the one it passes on, which must have been made first, and otherwise in the caller's order.
   Reports that cite each other in a circle name no first speaker, so one link of the circle is dropped. */
function sourcesFirst(items) {
  const order = new Set();
  while (order.size < items.length) {
    const waiting = items.filter(item => !order.has(item));
    let next = waiting.find(item => !item.cites || order.has(item.cites));
    if (!next) {
      next = waiting[0];
      for (const seen = new Set(); !seen.has(next); next = next.cites) seen.add(next);
      next.cites = null;
    }
    order.add(next);
  }
  return [...order];
}

/** The reports as a case for the engine, and the name behind each of its origin keys. */
function buildCase(question, items, values) {
  const actors = new Map();
  const sources = new Map();
  const actorFor = name => {
    if (!actors.has(name)) actors.set(name, { id: "a" + (actors.size + 1), kind: "person", name: { en: name } });
    return actors.get(name);
  };
  const sourceFor = name => {
    if (!sources.has(name)) sources.set(name, "s" + (sources.size + 1));
    return sources.get(name);
  };
  const basisOf = item => {
    if (item.reads) return { type: "observed", sourceId: sourceFor(item.from) };
    if (item.cites) return { type: "heard", from: item.cites.id };
    return item.from ? { type: "heard", fromActor: actorFor(item.from).id } : { type: item.basis };
  };
  const exhibits = sourcesFirst(items).map(item => {
    const actor = actorFor(item.source);
    if (item.interested) actor.interestedIn = ["q"];
    const exhibit = { id: item.id, actorId: actor.id, text: { en: `${item.source}: ${item.value.label.en}` }, claimId: "q", valueId: item.value.id };
    return isRecord(item) ? { ...exhibit, type: "record", sourceId: sourceFor(item.source) }
      : { ...exhibit, type: "statement", basis: basisOf(item) };
  });
  const withdrawals = items.filter(item => item.withdrawn).map(item => ({
    id: "w" + item.number, actorId: actorFor(item.source).id, type: "retraction",
    text: { en: `${item.source} withdraws report ${item.number}.` }, retracts: item.id,
  }));
  return {
    caseData: {
      schemaVersion: 1, id: "weighing", defaultLocale: "en", title: { en: question }, summary: { en: question }, tags: [],
      actors: [...actors.values()],
      claims: [{ id: "q", scope: "question", label: { en: question }, values }],
      exhibits: [...exhibits, ...withdrawals],
      checkpoints: [],
    },
    originNames: new Map([
      ...[...actors].map(([name, actor]) => ["actor:" + actor.id, name]),
      ...[...sources].map(([name, id]) => ["source:" + id, name]),
    ]),
  };
}

/**
 * @param {{question: string, reports: {source: string, answer: string, basis: string, from?: string,
 *   interested?: boolean, withdrawn?: boolean}[]}} input Reports in the order they were made, as far as that is known.
 */
export function weighEvidence({ question, reports } = {}) {
  question = clean(question);
  if (!question) return refuse("Say what the reports are about, such as \"When is the launch?\"", "question");
  if (!Array.isArray(reports) || reports.length === 0) return refuse("Give at least one report.", "reports");
  if (reports.length > MAX_REPORTS) return refuse(`Give at most ${MAX_REPORTS} reports.`, "reports");

  const { refusal, items, values } = readReports(reports);
  if (refusal) return refusal;
  linkReports(items);
  const { caseData, originNames } = buildCase(question, items, values);
  const errors = validateCase(caseData);
  if (errors.length) return refuse(errors.join(" "));

  const step = caseData.exhibits.length - 1;
  const { facts } = analyze(caseData, step);
  const factOf = item => facts.get(item.id);
  // The engine keeps people and records apart. Here a source is its name, so the count goes by name.
  const traced = origins => [...new Set(origins.map(origin => originNames.get(origin)))];
  const active = items.filter(item => !factOf(item).invalid);

  return {
    ok: true,
    question,
    reports: items.map(item => {
      const { grade, origin, invalid, direct } = factOf(item);
      const row = { report: item.number, source: item.source, answer: item.value.label.en, grade: GRADES[grade], tracesTo: originNames.get(origin) };
      return invalid ? { ...row, standing: direct ? "withdrawn" : "its source was withdrawn" } : row;
    }),
    independentSources: traced(active.map(item => factOf(item).origin)).length,
    answers: values.map(value => {
      const backing = active.filter(item => item.value === value).map(factOf);
      const from = traced(backing.map(fact => fact.origin));
      return {
        answer: value.label.en,
        reports: backing.length,
        independentSources: from.length,
        sources: from,
        strongest: backing.length ? GRADES[Math.max(...backing.map(fact => fact.grade))] : null,
      };
    }),
    judges: ORDER.filter(id => Object.hasOwn(judges, id)).map(id => {
      const verdict = run(caseData, id).steps[step].verdicts.q;
      return {
        judge: id,
        name: t(judgeInfo[id].name, "en"),
        verdict: verdict.status,
        answer: values.find(value => value.id === verdict.valueId)?.label.en ?? null,
        reports: verdict.mentionCount,
        independentSources: traced(verdict.origins).length,
        reason: verdict.note.en,
      };
    }),
    limits: "This counts where each report came from and how its source knows. It does not check whether any report is true.",
  };
}
