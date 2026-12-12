import { GRADE, isEvidence } from "./model.js";

/** Analyze only exhibits visible by this step. Step indices are zero-based. */
export function analyze(caseData, step = caseData.exhibits.length - 1) {
  const visible = caseData.exhibits.slice(0, step + 1);
  const evidence = visible.filter(isEvidence);
  const actors = new Map(caseData.actors.map(actor => [actor.id, actor]));
  const direct = new Map();
  const sources = new Map();

  for (const exhibit of visible) {
    if (exhibit.type === "retraction" && direct.get(exhibit.retracts)?.state !== "retracted") {
      direct.set(exhibit.retracts, { state: "retracted", cause: exhibit.id });
    }
    if (exhibit.supersedes && !direct.has(exhibit.supersedes)) {
      direct.set(exhibit.supersedes, { state: "superseded", cause: exhibit.id });
    }
    if (exhibit.type === "record") {
      const records = sources.get(exhibit.sourceId) ?? [];
      records.push(exhibit);
      sources.set(exhibit.sourceId, records);
    }
  }

  const facts = new Map();
  for (const exhibit of evidence) {
    if (exhibit.type === "record") {
      const event = direct.get(exhibit.id);
      facts.set(exhibit.id, {
        origin: `source:${exhibit.sourceId}`,
        rootId: exhibit.id,
        grade: GRADE.RECORD,
        direct: event?.state ?? null,
        invalid: event?.state ?? null,
        invalidBy: event ? exhibit.id : null,
        cause: event?.cause ?? null,
      });
    }
  }

  for (const exhibit of evidence) {
    if (exhibit.type === "record") continue;
    const basis = exhibit.basis;
    const parent = facts.get(basis.from);
    const records = basis.sourceId === undefined ? [] : sources.get(basis.sourceId) ?? [];
    const matching = records.filter(record =>
      record.claimId === exhibit.claimId && record.valueId === exhibit.valueId);
    const candidates = matching.length > 0 ? matching : records;
    const record = candidates.find(candidate => !facts.get(candidate.id).invalid) ?? candidates[0];
    const dependency = parent ?? facts.get(record?.id);
    const event = direct.get(exhibit.id);
    const interested = actors.get(exhibit.actorId)?.interestedIn?.includes(exhibit.claimId);
    let origin = `actor:${basis.fromActor ?? exhibit.actorId}`;
    if (basis.sourceId !== undefined) origin = `source:${basis.sourceId}`;
    if (parent) origin = parent.origin;

    facts.set(exhibit.id, {
      origin,
      rootId: dependency?.rootId ?? exhibit.id,
      grade: basis.type === "observed" && !interested ? GRADE.WITNESS : GRADE.CLAIM,
      direct: event?.state ?? null,
      invalid: event?.state ?? dependency?.invalid ?? null,
      invalidBy: event ? exhibit.id : dependency?.invalidBy ?? null,
      cause: event?.cause ?? dependency?.invalidBy ?? null,
    });
  }

  return { evidence, facts };
}

export function exhibitStates(caseData, step = caseData.exhibits.length - 1) {
  const { facts } = analyze(caseData, step);
  return Object.fromEntries(caseData.exhibits.map((exhibit, index) => {
    const fact = facts.get(exhibit.id);
    const state = index > step ? "future" : fact?.direct ?? (fact?.invalid ? "source-inactive" : "active");
    return [exhibit.id, {
      grade: fact?.grade ?? null,
      origin: fact?.origin ?? null,
      rootId: fact?.rootId ?? null,
      state,
      cause: fact?.cause ?? null,
    }];
  }));
}

/** Return the deletion closure, excluding the exhibit itself. */
export function dependents(caseData, exhibitId) {
  const { exhibits } = caseData;
  if (!exhibits.some(exhibit => exhibit.id === exhibitId)) return [];
  const removed = new Set([exhibitId]);
  const records = exhibits.filter(exhibit => exhibit.type === "record");
  const listedSources = new Set(records.map(exhibit => exhibit.sourceId));
  let previousSize;
  do {
    previousSize = removed.size;
    const remainingSources = new Set(records.filter(exhibit => !removed.has(exhibit.id)).map(exhibit => exhibit.sourceId));
    for (const exhibit of exhibits) {
      const source = exhibit.basis?.sourceId;
      if (removed.has(exhibit.basis?.from) || removed.has(exhibit.retracts) || removed.has(exhibit.supersedes)
        || (listedSources.has(source) && !remainingSources.has(source))) removed.add(exhibit.id);
    }
  } while (removed.size > previousSize);

  return exhibits.filter(exhibit => exhibit.id !== exhibitId && removed.has(exhibit.id)).map(exhibit => exhibit.id);
}
