import { diverge, exhibitStates, judgeInfo, judges, run, score, t } from "../engine/index.js";
import { links, partners } from "../ui/config.js";
import { translate } from "../ui/i18n.js";
import { timeline as selectTimeline, whatIfChoices } from "../ui/model.js";
import { caseHref } from "../ui/router.js";

/* What the court's assistant reads, as plain JSON, and the checks each of its changes passes before the page runs
   it. Nothing here touches the page: the page's own actions (site-actions.js) and the reads this site shares with
   other agent sites (bridge/bridge-actions.js) both use this module. */

export const ORIGINAL = "original";
const NO_CASE = "No case is open. Open one first.";
const STANDING = { retracted: "withdrawn", superseded: "replaced", "source-inactive": "its source was withdrawn or replaced" };

const refuse = (reason, field) => (field ? { ok: false, reason, field } : { ok: false, reason });

/** Text, numbers and names for one case, in one language. Exhibit numbers are the #n the page shows. */
function reader(caseData, locale) {
  const say = text => t(text, locale, caseData.defaultLocale);
  const positions = new Map(caseData.exhibits.map((exhibit, index) => [exhibit.id, index]));
  const actors = new Map(caseData.actors.map(actor => [actor.id, actor]));
  const claims = new Map(caseData.claims.map(claim => [claim.id, claim]));
  return {
    say, actors, claims,
    number: id => (positions.has(id) ? "#" + (positions.get(id) + 1) : null),
    person: id => (actors.has(id) ? say(actors.get(id).name) : id),
    value: (claimId, valueId) => (valueId == null ? null
      : say(claims.get(claimId)?.values.find(value => value.id === valueId)?.label) || valueId),
  };
}

function timelines(original, locale) {
  return [
    { id: ORIGINAL, label: translate(locale, "original") },
    ...(original.variants ?? []).map(variant => ({ id: variant.id, label: t(variant.label, locale, original.defaultLocale) })),
  ];
}

function originName(origin, read) {
  const split = origin.indexOf(":");
  const id = origin.slice(split + 1);
  return origin.slice(0, split) === "source" ? "record " + id : read.person(id);
}

function basisText(basis, read) {
  if (basis.type === "observed") return basis.sourceId ? "read record " + basis.sourceId : "saw it firsthand";
  if (basis.type === "heard") return "heard it from " + (basis.from ? read.number(basis.from) : read.person(basis.fromActor));
  return basis.type === "self" ? "says it about themselves" : "gave no source";
}

function exhibitDigest(caseData, index, states, read) {
  const exhibit = caseData.exhibits[index];
  const actor = read.actors.get(exhibit.actorId);
  const digest = {
    number: index + 1,
    by: read.person(exhibit.actorId) + (actor?.role ? ` (${read.say(actor.role)})` : ""),
    kind: exhibit.type,
    says: read.say(exhibit.text),
  };
  if (exhibit.claimId) {
    digest.claim = read.say(read.claims.get(exhibit.claimId).label);
    digest.value = read.value(exhibit.claimId, exhibit.valueId);
  }
  if (exhibit.type === "record") digest.basis = "record " + exhibit.sourceId;
  if (exhibit.type === "statement") {
    digest.basis = basisText(exhibit.basis, read);
    if (actor?.interestedIn?.includes(exhibit.claimId)) digest.interested = true;
  }
  if (exhibit.retracts) digest.withdraws = read.number(exhibit.retracts);
  if (exhibit.supersedes) digest.replaces = read.number(exhibit.supersedes);
  const fact = states[exhibit.id];
  if (fact?.origin) digest.tracesTo = originName(fact.origin, read);
  if (Object.hasOwn(STANDING, fact?.state)) digest.standing = STANDING[fact.state];
  return digest;
}

function verdictDigest(claim, verdict, read, locale) {
  return {
    claim: read.say(claim.label),
    verdict: verdict.status,
    value: read.value(claim.id, verdict.valueId),
    support: verdict.support.map(read.number),
    reports: verdict.mentionCount,
    independentSources: verdict.origins.length,
    against: verdict.dissent.map(read.number),
    reason: t(verdict.note, locale, "en"),
  };
}

function judgeName(id, locale) {
  return t(judgeInfo[id].name, locale);
}

/** The cases a visitor can open, in the page's language. */
export function catalog(cases, locale) {
  return cases.map(caseData => {
    const say = text => t(text, locale, caseData.defaultLocale);
    return {
      id: caseData.id, title: say(caseData.title), summary: say(caseData.summary), tags: caseData.tags,
      exhibits: caseData.exhibits.length, timelines: timelines(caseData, locale).map(item => item.id),
    };
  });
}

/** The judges, with the rule each one follows. */
export function judgeList(locale) {
  return Object.keys(judges).map(id => ({
    id, name: judgeName(id, locale), creed: t(judgeInfo[id].creed, locale), rule: t(judgeInfo[id].rule, locale),
  }));
}

function judgeAt(model, judgeId, step, read, locale) {
  const outcome = model.replays.get(judgeId).steps[step];
  const decision = outcome?.decision && model.caseData.decision ? read.say(model.caseData.decision[outcome.decision]) : null;
  const firstError = model.scores.get(judgeId).firstError;
  return {
    id: judgeId,
    name: judgeName(judgeId, locale),
    verdicts: outcome ? model.caseData.claims.map(claim => verdictDigest(claim, outcome.verdicts[claim.id], read, locale)) : [],
    decision,
    firstMistake: firstError ? read.number(firstError.exhibitId) : null,
  };
}

/** The open case as the page shows it: the exhibit on screen, both judges' verdicts there and any what-ifs. */
export function replayDigest(replay, locale) {
  const { original, model, caseData, left, right, step, edits, changed } = replay;
  const read = reader(caseData, locale);
  const states = exhibitStates(caseData, step);
  const choices = timelines(original, locale);
  const here = caseData.exhibits[step]?.id;
  const split = diverge(model.replays.get(left), model.replays.get(right));
  const branch = [...model.markers].find(([, marker]) => marker.branch)?.[0];
  const checked = (judgeId, point) => model.scores.get(judgeId).checkpoints
    .find(check => check.exhibitId === point.after && check.claimId === point.claimId)?.correct ?? null;
  return {
    id: original.id,
    title: read.say(original.title),
    question: caseData.decision ? read.say(caseData.decision.question) : null,
    timeline: choices.find(item => item.id === (replay.timeline ?? ORIGINAL)),
    timelines: choices,
    exhibits: caseData.exhibits.length,
    shown: here ? exhibitDigest(caseData, step, states, read) : null,
    left: judgeAt(model, left, step, read, locale),
    right: judgeAt(model, right, step, read, locale),
    firstSplit: split ? read.number(split.exhibitId) : null,
    whatIfs: {
      count: edits,
      changed: changed.map(read.number).filter(Boolean),
      verdictsChangeAt: branch ? read.number(branch) : null,
    },
    // A what-if has no answer key: only the cases' own timelines say what the ideal verdict is.
    hasAnswerKey: caseData.checkpoints.length > 0,
    answerKeyHere: caseData.checkpoints.filter(point => point.after === here).map(point => ({
      claim: read.say(read.claims.get(point.claimId).label),
      verdict: point.status,
      value: read.value(point.claimId, point.valueId),
      why: read.say(point.rationale),
      leftCorrect: checked(left, point),
      rightCorrect: checked(right, point),
    })),
  };
}

/**
 * Everything the assistant reads before it answers about the page. `comparison` is the AI map's and `counter` the
 * counter page's, if it is open.
 */
export function courtState({ cases, page, locale, replay, comparison, counter, problem }) {
  if (!cases) return { page: problem ? "unavailable" : "loading", language: locale, ...(problem ? { problem } : {}) };
  return {
    page,
    language: locale,
    openCase: replay ? replayDigest(replay, locale) : null,
    ...(page === "web" ? { comparedSites: comparison ?? null } : {}),
    ...(page === "count" ? { sourceCounter: counter ?? null } : {}),
    cases: catalog(cases, locale),
    judges: judgeList(locale),
    links: { contribute: links.contribute, writeCase: links.writeCase, addJudge: links.addJudge },
    partnerSites: partners.map(site => ({ name: site.name, link: site.page })),
  };
}

/** One case in full, without changing the page: every exhibit, the answer key and how each judge does. */
export function caseRecord(original, { timeline = ORIGINAL, locale = "en" } = {}) {
  const ids = timelines(original, locale);
  if (!ids.some(item => item.id === timeline)) {
    return refuse(`Case ${original.id} has no timeline "${timeline}". Timelines: ${ids.map(item => item.id).join(", ")}.`, "timeline");
  }
  const caseData = selectTimeline(original, timeline === ORIGINAL ? null : timeline).case;
  const read = reader(caseData, locale);
  const states = exhibitStates(caseData);
  const verdictOf = (claimId, verdict) => ({ verdict: verdict.status, value: read.value(claimId, verdict.valueId) });
  return {
    id: original.id,
    title: read.say(original.title),
    summary: read.say(original.summary),
    language: locale,
    timeline: ids.find(item => item.id === timeline),
    timelines: ids,
    question: caseData.decision ? read.say(caseData.decision.question) : null,
    claims: caseData.claims.map(claim => ({ claim: read.say(claim.label), values: claim.values.map(value => read.say(value.label)) })),
    exhibits: caseData.exhibits.map((exhibit, index) => exhibitDigest(caseData, index, states, read)),
    answerKey: caseData.checkpoints.map(point => ({
      after: read.number(point.after),
      claim: read.say(read.claims.get(point.claimId).label),
      ...verdictOf(point.claimId, point),
      why: read.say(point.rationale),
    })),
    judges: Object.keys(judges).map(id => {
      const replay = run(caseData, id);
      const result = score(caseData, replay);
      const miss = result.firstError;
      // When this judge's verdict on a claim changes, exhibit by exhibit.
      const changes = [];
      for (const claim of caseData.claims) {
        let before = "";
        for (const step of replay.steps) {
          const verdict = step.verdicts[claim.id];
          const now = verdict.status + "/" + verdict.valueId;
          if (now !== before) changes.push({ after: read.number(step.exhibitId), claim: read.say(claim.label), ...verdictOf(claim.id, verdict) });
          before = now;
        }
      }
      return {
        id, name: judgeName(id, locale), correct: result.correct, of: result.total,
        firstMistake: miss ? {
          after: read.number(miss.exhibitId),
          claim: read.say(read.claims.get(miss.claimId).label),
          gave: miss.actual ? verdictOf(miss.claimId, miss.actual) : null,
          expected: verdictOf(miss.claimId, miss.expected),
          mistakes: miss.labels.map(label => translate(locale, "error." + label + ".name")),
        } : null,
        verdictChanges: changes,
      };
    }),
  };
}

function checkJudges(args) {
  for (const side of ["left", "right"]) {
    if (args[side] !== undefined && !Object.hasOwn(judges, args[side])) {
      return refuse(`There is no judge "${args[side]}". Judges: ${Object.keys(judges).join(", ")}.`, side);
    }
  }
  return null;
}

function checkExhibit(caseData, number, where) {
  const count = caseData.exhibits.length;
  return Number.isInteger(number) && number >= 1 && number <= count ? null
    : refuse(`Exhibit numbers in ${where} run from 1 to ${count}.`, "exhibit");
}

/** Where to open a case: its address, or the reason it cannot open. */
export function planOpenCase(cases, args) {
  const original = cases.find(item => item.id === args.caseId);
  if (!original) return refuse(`There is no case "${args.caseId}". Cases: ${cases.map(item => item.id).join(", ")}.`, "caseId");
  const timeline = args.timeline ?? ORIGINAL;
  const ids = timelines(original, "en").map(item => item.id);
  if (!ids.includes(timeline)) return refuse(`Case ${original.id} has no timeline "${timeline}". Timelines: ${ids.join(", ")}.`, "timeline");
  const variant = timeline === ORIGINAL ? undefined : timeline;
  const scenario = selectTimeline(original, variant).case;
  if (args.exhibit !== undefined) {
    const problem = checkExhibit(scenario, args.exhibit, "this timeline");
    if (problem) return problem;
  }
  return checkJudges(args) ?? {
    ok: true,
    href: caseHref(original.id, { variant, step: scenario.exhibits[args.exhibit - 1]?.id, left: args.left, right: args.right }),
  };
}

/** Which exhibit and judges to show in the open case. */
export function planReplay(replay, args) {
  if (!replay) return refuse(NO_CASE);
  if (args.exhibit === undefined && args.left === undefined && args.right === undefined) {
    return refuse("Say which exhibit to show or which judges to compare.");
  }
  if (args.exhibit !== undefined) {
    const problem = checkExhibit(replay.caseData, args.exhibit, "the open case");
    if (problem) return problem;
  }
  const sides = Object.fromEntries(["left", "right"].filter(side => args[side] !== undefined).map(side => [side, args[side]]));
  return checkJudges(args) ?? { ok: true, step: args.exhibit === undefined ? undefined : args.exhibit - 1, sides };
}

/** One what-if on the open case, as the page's what-if menu offers it. */
export function planWhatIf(replay, args) {
  if (!replay) return refuse(NO_CASE);
  const problem = checkExhibit(replay.caseData, args.exhibit, "the open case");
  if (problem) return problem;
  const exhibit = replay.caseData.exhibits[args.exhibit - 1];
  const offered = whatIfChoices(exhibit);
  if (!offered.includes(args.change)) {
    return refuse(`Exhibit #${args.exhibit} offers these what-ifs: ${offered.join(", ")}.`, "change");
  }
  const basis = ["observed", "self", "unstated"].includes(args.change) ? args.change : undefined;
  return { ok: true, exhibitId: exhibit.id, action: basis ? "change-basis" : args.change, basis };
}

export const noCase = () => refuse(NO_CASE);
