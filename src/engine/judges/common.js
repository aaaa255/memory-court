import { decide } from "../decision.js";
import { STATUS } from "../model.js";
import { analyze } from "../provenance.js";

export const notes = {
  unknown: { en: "No evidence has appeared.", zh: "还没有证物。" },
  withdrawn: { en: "The evidence was withdrawn.", zh: "证物已撤回。" },
  superseded: { en: "The evidence was superseded.", zh: "证物已被取代。" },
  source: { en: "The cited evidence is no longer active.", zh: "引用的源头已经失效。" },
  latest: { en: "The latest eligible exhibit determines the verdict.", zh: "采用最近一条符合条件的证物。" },
  votes: { en: "This value has the most votes.", zh: "这个值收到的票最多。" },
  tied: { en: "The leading values have equal votes.", zh: "票数领先的值票数相同。" },
  one: { en: "There is only one vote.", zh: "只有一票。" },
  highest: { en: "The strongest active evidence supports this value.", zh: "当前最高等级的证物支持这个值。" },
  conflict: { en: "The strongest active evidence supports conflicting values.", zh: "当前最高等级的证物支持不同的值。" },
  weak: { en: "The available evidence consists only of claims.", zh: "现有证物只有说法。" },
  weakConflict: { en: "The claims conflict, and stronger evidence is missing.", zh: "说法互相冲突，缺少更高等级的证物。" },
};

export function byValue(evidence) {
  const groups = new Map();
  for (const exhibit of evidence) {
    const group = groups.get(exhibit.valueId) ?? [];
    group.push(exhibit);
    groups.set(exhibit.valueId, group);
  }
  return groups;
}

export function makeVerdict(claim, facts, {
  status, valueId = null, support = [], mentions = support, dissent = [], note,
}) {
  return {
    status,
    scope: claim.scope,
    valueId,
    support: support.map(exhibit => exhibit.id),
    origins: [...new Set(mentions.map(exhibit => facts.get(exhibit.id).origin))],
    mentionCount: mentions.length,
    dissent: dissent.map(exhibit => exhibit.id),
    note,
  };
}

export function noEvidence(claim, facts, history) {
  if (history.length === 0) {
    return makeVerdict(claim, facts, { status: STATUS.UNKNOWN, note: notes.unknown });
  }
  const reasons = new Set(history.map(exhibit => {
    const fact = facts.get(exhibit.id);
    if (!fact.direct) return notes.source;
    return fact.direct === "superseded" ? notes.superseded : notes.withdrawn;
  }));
  const note = {
    en: [...reasons].map(reason => reason.en).join(" "),
    zh: [...reasons].map(reason => reason.zh).join(""),
  };
  return makeVerdict(claim, facts, { status: STATUS.WITHDRAWN, note });
}

export function lastVerdict(claim, facts, history, eligible) {
  const last = eligible.at(-1);
  if (!last) return noEvidence(claim, facts, history);
  return makeVerdict(claim, facts, {
    status: STATUS.ESTABLISHED,
    valueId: last.valueId,
    support: [last],
    mentions: eligible.filter(exhibit => exhibit.valueId === last.valueId),
    dissent: eligible.filter(exhibit => exhibit.valueId !== last.valueId),
    note: notes.latest,
  });
}

export function judgeClaims(caseData, step, evaluate) {
  const { evidence, facts } = analyze(caseData, step);
  const verdicts = Object.fromEntries(caseData.claims.map(claim => [
    claim.id,
    evaluate(claim, facts, evidence.filter(exhibit => exhibit.claimId === claim.id)),
  ]));
  return { verdicts, decision: decide(caseData, verdicts) };
}
