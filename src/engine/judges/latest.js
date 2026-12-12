import { judgeClaims, lastVerdict } from "./common.js";

export const meta = {
  name: { en: "The Latest", zh: "只看最新" },
  creed: { en: "Believes the latest report that was not taken back.", zh: "相信最近一条没被撤回的说法。" },
  rule: { en: "Drops directly withdrawn or replaced exhibits and establishes the latest remaining value. It does not follow sources.", zh: "去掉被直接撤回或取代的证物，认定剩下的最新值。它不追溯来源。" },
};

export function latest(caseData, step) {
  return judgeClaims(caseData, step, (claim, facts, history) => {
    const eligible = history.filter(exhibit => !facts.get(exhibit.id).direct);
    return lastVerdict(claim, facts, history, eligible);
  });
}
