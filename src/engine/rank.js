import { materializeVariant } from "./fork.js";
import { judges } from "./judges/index.js";
import { ERROR_LABEL } from "./model.js";
import { run } from "./run.js";
import { score } from "./score.js";

export function rank(cases, judgeIds = Object.keys(judges), locale = "en") {
  const scenarios = cases.flatMap(caseData => [
    caseData,
    ...(caseData.variants ?? []).map(variant => {
      const result = materializeVariant(caseData, variant.id);
      if (result.errors.length) throw new Error(result.errors.join("\n"));
      return result.case;
    }),
  ]);
  const rows = judgeIds.map(judgeId => {
    let correct = 0;
    let total = 0;
    const errors = Object.fromEntries(Object.values(ERROR_LABEL).map(label => [label, 0]));
    for (const caseData of scenarios) {
      const result = score(caseData, run(caseData, judgeId));
      correct += result.correct;
      total += result.total;
      for (const checkpoint of result.checkpoints) {
        for (const label of checkpoint.labels) errors[label]++;
      }
    }
    return { judgeId, correct, total, accuracy: total === 0 ? null : correct / total, errors };
  });

  rows.sort((a, b) => b.correct - a.correct);
  return { locale, scenarios: scenarios.length, rows };
}
