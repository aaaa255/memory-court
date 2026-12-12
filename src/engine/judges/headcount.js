import { STATUS } from "../model.js";
import { byValue, judgeClaims, makeVerdict, noEvidence, notes } from "./common.js";

export const meta = {
  name: { en: "The Headcount", zh: "数人头" },
  creed: { en: "Two agreeing voices make a fact.", zh: "两个人说法一致，就算事实。" },
  rule: { en: "Drops directly withdrawn exhibits and counts one vote per remaining exhibit. A sole leader needs two votes; a tie is contested and a single vote is unverified.", zh: "去掉直接撤回的证物，剩下的每条算一票。领先者至少两票才认定，平票有争议，单票未证实。" },
};

export function headcount(caseData, step) {
  return judgeClaims(caseData, step, (claim, facts, history) => {
    const eligible = history.filter(exhibit => facts.get(exhibit.id).direct !== "retracted");
    if (eligible.length === 0) return noEvidence(claim, facts, history);

    const groups = [...byValue(eligible)];
    const count = Math.max(...groups.map(([, group]) => group.length));
    const leaders = new Set(groups.filter(([, group]) => group.length === count).map(([valueId]) => valueId));
    const support = eligible.filter(exhibit => leaders.has(exhibit.valueId));
    const dissent = eligible.filter(exhibit => !leaders.has(exhibit.valueId));
    if (leaders.size > 1) {
      return makeVerdict(claim, facts, { status: STATUS.CONTESTED, support, dissent, note: notes.tied });
    }

    return makeVerdict(claim, facts, {
      status: count >= 2 ? STATUS.ESTABLISHED : STATUS.UNVERIFIED,
      valueId: support[0].valueId,
      support,
      dissent,
      note: count >= 2 ? notes.votes : notes.one,
    });
  });
}
