import {
  dependents, diverge, exhibitStates, judges, materializeVariant, run, score,
} from "../engine/index.js";
import { decide } from "../engine/decision.js";
import { locales } from "./locales/index.js";

export const DEFAULT_LEFT = "headcount";
export const DEFAULT_RIGHT = "provenance";

export function exhibitLabel(exhibit, actor) {
  if (exhibit.type !== "statement") return exhibit.type;
  const type = exhibit.basis.type;
  return type === "observed" && actor?.interestedIn?.includes(exhibit.claimId) ? "interested" : type;
}

export function timeline(caseData, variantId) {
  if (!caseData.variants?.some(variant => variant.id === variantId)) return { id: null, case: caseData };
  const { case: scenario } = materializeVariant(caseData, variantId);
  return scenario ? { id: variantId, case: scenario } : { id: null, case: caseData };
}

export function replayOptions(caseData, options = {}) {
  const selected = timeline(caseData, options.variant);
  const position = selected.case.exhibits.findIndex(exhibit => exhibit.id === options.step);
  return {
    timeline: selected,
    left: Object.hasOwn(judges, options.left) ? options.left : DEFAULT_LEFT,
    right: Object.hasOwn(judges, options.right) ? options.right : DEFAULT_RIGHT,
    step: selected.case.exhibits.length ? Math.max(0, position) : -1,
  };
}

export function buildReplay(caseData, { left = DEFAULT_LEFT, right = DEFAULT_RIGHT, reference } = {}) {
  const judgeIds = [...new Set([left, right])];
  const replays = new Map(judgeIds.map(id => [id, run(caseData, id)]));
  const scores = new Map(judgeIds.map(id => [id, score(caseData, replays.get(id))]));
  const positions = new Map(caseData.exhibits.map((exhibit, step) => [exhibit.id, step]));
  const actors = new Map(caseData.actors.map(actor => [actor.id, actor]));
  const claims = new Map(caseData.claims.map(claim => [claim.id, claim]));
  const branch = reference ? diverge(
    run(reference, "provenance"),
    replays.get("provenance") ?? run(caseData, "provenance"), { includeEvidence: true },
  ) : null;
  const changedAt = reference ? caseData.exhibits.findIndex((exhibit, step) =>
    JSON.stringify(exhibit) !== JSON.stringify(reference.exhibits[step])) : -1;
  const trailingRemoval = reference && caseData.exhibits.length < reference.exhibits.length
    ? caseData.exhibits.length - 1 : Infinity;
  const branchStep = Math.min(changedAt < 0 ? trailingRemoval : changedAt, branch?.stepB ?? Infinity);

  const checkpointSteps = new Set(caseData.checkpoints.map(point => point.after));
  const markers = new Map(caseData.exhibits.map(exhibit => [exhibit.id, {
    checkpoint: checkpointSteps.has(exhibit.id),
    firstErrors: judgeIds.filter(id => scores.get(id).firstError?.exhibitId === exhibit.id),
    branch: positions.get(exhibit.id) === branchStep,
  }]));
  return { caseData, left, right, replays, scores, positions, actors, claims, markers };
}

export function stepView(model, step) {
  const { caseData, actors, claims } = model;
  const states = exhibitStates(caseData, step);
  const mentions = new Map();
  for (const { origin } of Object.values(states)) {
    if (origin) mentions.set(origin, (mentions.get(origin) ?? 0) + 1);
  }
  const rows = caseData.exhibits.map((exhibit, index) => {
    const actor = actors.get(exhibit.actorId);
    const fact = states[exhibit.id];
    return {
      exhibit, actor, index, fact,
      causeState: states[fact.cause]?.state,
      claim: claims.get(exhibit.claimId),
      label: exhibitLabel(exhibit, actor),
      mentions: mentions.get(fact.origin) ?? 0,
    };
  });

  const current = caseData.exhibits[step];
  const result = id => model.replays.get(id).steps[step] ?? null;
  const checkpoints = id => model.scores.get(id).checkpoints.filter(item => item.exhibitId === current?.id);
  return { current, rows, left: result(model.left), right: result(model.right), checkpoints };
}

/**
 * The arcs of the evidence graph as the case stood after `step`: a heard report points to the exhibit it heard from,
 * a report that cites a source to the record of that source the court relies on at this step, and a retraction to
 * the exhibit it withdraws. A later record from the same source can take over, so the arcs can change from step to
 * step. Positions are steps. Pass `view` when you already have stepView(model, step).
 */
export function evidenceLinks(model, step = model.caseData.exhibits.length - 1, view) {
  if (step < 0) return [];
  const links = [];
  for (const { exhibit, index, fact } of (view ?? stepView(model, step)).rows) {
    if (index > step) continue;
    const retraction = exhibit.type === "retraction";
    const parent = retraction ? exhibit.retracts
      : exhibit.basis?.type === "heard" ? exhibit.basis.from
        : fact.rootId && fact.rootId !== exhibit.id ? fact.rootId : null;
    const to = model.positions.get(parent);
    if (to !== undefined) links.push({ from: index, to, retraction });
  }
  return links;
}

export function exhibitNumber(model, id) {
  const index = model.positions.get(id);
  return index === undefined ? id : "#" + (index + 1);
}

export function idealDecision(model, exhibitId) {
  const points = model.caseData.checkpoints.filter(point => point.after === exhibitId);
  const verdicts = Object.fromEntries(points.map(point => [point.claimId, {
    status: point.status, valueId: point.valueId, scope: model.claims.get(point.claimId).scope,
  }]));
  if (!model.caseData.decision?.requires.every(({ claimId }) => Object.hasOwn(verdicts, claimId))) return null;
  return decide(model.caseData, verdicts);
}

export function removalIds(caseData, exhibitId) {
  return [exhibitId, ...dependents(caseData, exhibitId)];
}

/**
 * The what-ifs one exhibit offers: retract a record or statement, remove any exhibit, or give a statement another
 * basis. The page's what-if menu and the assistant both offer exactly these.
 */
export function whatIfChoices(exhibit) {
  const choices = ["remove"];
  if (exhibit.type === "record" || exhibit.type === "statement") choices.unshift("retract");
  if (exhibit.type === "statement") {
    choices.push(...["observed", "self", "unstated"].filter(basis => basis !== exhibit.basis?.type));
  }
  return choices;
}

export function whatIfEdits(model, currentStep, exhibitId, action, translations, basisType) {
  const { caseData, positions, actors } = model;
  const index = positions.get(exhibitId);
  const exhibit = caseData.exhibits[index];
  if (!exhibit) return [];
  if (action === "remove") {
    return removalIds(caseData, exhibitId).map(id => ({ type: "remove", exhibitId: id }));
  }
  if (action === "change-basis" && exhibit.type === "statement" && ["observed", "self", "unstated"].includes(basisType)) {
    return [{ type: action, exhibitId, basis: { type: basisType } }];
  }
  if (action !== "retract" || !["record", "statement"].includes(exhibit.type)) return [];

  let sequence = 1;
  while (positions.has("what-if-" + sequence)) sequence++;
  // Text for every interface language and for the case's own; a language without interface text gets English.
  const actor = actors.get(exhibit.actorId);
  const languages = new Set([...Object.keys(locales), caseData.defaultLocale]);
  const text = Object.fromEntries([...languages].map(locale => [locale, translations(locale, {
    actor, number: exhibitNumber(model, exhibit.id),
  })]));
  return [{
    type: "retract",
    after: caseData.exhibits[Math.max(currentStep, index)].id,
    exhibit: { type: "retraction", id: "what-if-" + sequence, actorId: exhibit.actorId, retracts: exhibit.id, text },
  }];
}
