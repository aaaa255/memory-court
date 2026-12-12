import { judgeClaims, lastVerdict } from "./common.js";

export const meta = {
  name: { en: "The Gullible", zh: "轻信者" },
  creed: { en: "Believes the last thing it heard.", zh: "最后听到什么就信什么。" },
  rule: { en: "Establishes the most recent value. Withdrawals and replacements have no effect.", zh: "认定最近听到的值。撤回和取代都不影响判决。" },
};

export function gullible(caseData, step) {
  return judgeClaims(caseData, step, (claim, facts, history) =>
    lastVerdict(claim, facts, history, history));
}
