import { GRADE, STATUS } from "../model.js";
import { byValue, judgeClaims, makeVerdict, noEvidence, notes } from "./common.js";

export const meta = {
  name: { en: "The Provenance", zh: "溯源" },
  creed: { en: "Follows every claim back to its source.", zh: "每条说法都追到源头。" },
  rule: { en: "Follows dependencies and discards inactive evidence. The strongest active evidence determines whether a value is established, contested, or unverified.", zh: "追溯依赖，排除失效证物，再用最高等级的有效证物判定已认定、有争议或未证实。" },
};

export function provenance(caseData, step) {
  return judgeClaims(caseData, step, (claim, facts, history) => {
    const active = history.filter(exhibit => !facts.get(exhibit.id).invalid);
    if (active.length === 0) return noEvidence(claim, facts, history);

    const grade = Math.max(...active.map(exhibit => facts.get(exhibit.id).grade));
    const strongest = active.filter(exhibit => facts.get(exhibit.id).grade === grade);
    const leaders = byValue(strongest);
    const agreedValue = leaders.size === 1 ? strongest[0].valueId : null;
    if (grade === GRADE.CLAIM) {
      return makeVerdict(claim, facts, {
        status: STATUS.UNVERIFIED,
        valueId: agreedValue,
        support: strongest,
        note: agreedValue === null ? notes.weakConflict : notes.weak,
      });
    }

    return makeVerdict(claim, facts, {
      status: agreedValue === null ? STATUS.CONTESTED : STATUS.ESTABLISHED,
      valueId: agreedValue,
      support: strongest,
      mentions: active.filter(exhibit => leaders.has(exhibit.valueId)),
      dissent: active.filter(exhibit => !leaders.has(exhibit.valueId)),
      note: agreedValue === null ? notes.conflict : notes.highest,
    });
  });
}
