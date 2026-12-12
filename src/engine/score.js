import { ERROR_LABEL, GRADE, STATUS } from "./model.js";
import { analyze } from "./provenance.js";

function classify(actual, expected, context) {
  if (!actual) return [ERROR_LABEL.OTHER];
  const { evidence, facts } = context;
  const support = actual.support.map(id => facts.get(id)).filter(Boolean);
  const labels = [];

  if (actual.status === STATUS.ESTABLISHED && support.length > 0) {
    const sources = new Set(support.map(fact => fact.origin));
    if (support.length >= 2 && sources.size < support.length) {
      labels.push(ERROR_LABEL.ECHO);
    }
    const selfReports = new Set(evidence.filter(exhibit =>
      exhibit.basis?.type === "self" || (exhibit.basis?.type === "observed" && facts.get(exhibit.id).grade === GRADE.CLAIM))
      .map(exhibit => exhibit.id));
    if (support.every(fact => fact.grade === GRADE.CLAIM)) {
      labels.push(support.some(fact => selfReports.has(fact.rootId)) ? ERROR_LABEL.SELF : ERROR_LABEL.RUMOR);
    }
  }

  if (support.some(fact => fact.invalid === "retracted")) labels.push(ERROR_LABEL.RETRACTION);
  if (expected.status === STATUS.CONTESTED && actual.status === STATUS.ESTABLISHED) labels.push(ERROR_LABEL.CONFLICT);
  if (support.some(fact => fact.invalid === "superseded")) labels.push(ERROR_LABEL.STALE);
  if (expected.status === STATUS.ESTABLISHED && actual.status !== STATUS.ESTABLISHED) labels.push(ERROR_LABEL.SKEPTICAL);
  return labels.length ? labels : [ERROR_LABEL.OTHER];
}

function matches(expected, actual) {
  return expected.status === actual?.status
    && (expected.valueId ?? null) === (actual.valueId ?? null);
}

export function score(caseData, replay) {
  const positions = new Map(replay.steps.map((step, index) => [step.exhibitId, index]));
  const ordered = [...caseData.checkpoints].sort((a, b) => positions.get(a.after) - positions.get(b.after));
  const checkpoints = ordered.map(expected => {
    const step = positions.get(expected.after);
    const actual = replay.steps[step]?.verdicts[expected.claimId] ?? null;
    const correct = matches(expected, actual);
    const labels = correct ? [] : classify(actual, expected, analyze(caseData, step));
    return { exhibitId: expected.after, claimId: expected.claimId, expected, actual, correct, labels };
  });
  return {
    correct: checkpoints.filter(check => check.correct).length,
    total: checkpoints.length,
    checkpoints,
    firstError: checkpoints.find(check => !check.correct) ?? null,
  };
}
