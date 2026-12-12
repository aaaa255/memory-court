import { materializeVariant } from "./fork.js";
import { run } from "./run.js";
import { validateCase } from "./schema.js";
import { score } from "./score.js";

function discrepancies(caseData, label) {
  return score(caseData, run(caseData, "provenance")).checkpoints
    .filter(check => !check.correct)
    .map(({ exhibitId, claimId, expected, actual }) => {
      const describe = verdict => verdict.valueId ? `${verdict.status} ${verdict.valueId}` : verdict.status;
      return `${label} / checkpoint ${exhibitId} / ${claimId}: Expected ${describe(expected)}, but the provenance judge returns ${describe(actual)}. Review the evidence and the expected verdict.`;
    });
}

/** Accept a parsed case object or JSON text. A bad structure never produces a case. */
export function load(json) {
  let caseData;
  try {
    caseData = typeof json === "string" ? JSON.parse(json) : structuredClone(json);
  } catch (error) {
    return { case: null, errors: [`Could not read the case as JSON: ${error.message}`], warnings: [] };
  }
  const errors = validateCase(caseData);
  if (errors.length) return { case: null, errors, warnings: [] };

  const warnings = discrepancies(caseData, caseData.id);
  for (const variant of caseData.variants ?? []) {
    const result = materializeVariant(caseData, variant.id);
    errors.push(...result.errors);
    if (result.case) warnings.push(...discrepancies(result.case, `${caseData.id} variant ${variant.id}`));
  }

  return { case: errors.length ? null : caseData, errors, warnings };
}
