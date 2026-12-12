import { validateCase } from "./schema.js";

function applyEdits(caseData, edits, variant) {
  const result = structuredClone(caseData);
  const { exhibits } = result;
  delete result.variants;
  delete result.truth;
  result.checkpoints = structuredClone(variant?.checkpoints ?? []);
  const errors = [];
  const report = message => errors.push(`${caseData.id} / ${variant ? `variant ${variant.id}` : "fork"}: ${message}`);

  if (!Array.isArray(edits)) {
    report("Provide an array of edits.");
    return { case: null, errors };
  }

  for (const edit of edits) {
    const index = exhibits.findIndex(exhibit => exhibit.id === edit?.exhibitId);
    switch (edit?.type) {
      case "remove":
        if (index < 0) report(`Cannot remove exhibit "${edit.exhibitId}". Choose an existing exhibit id.`);
        else exhibits.splice(index, 1);
        break;
      case "retract": {
        const anchor = edit.after === undefined ? exhibits.length - 1
          : exhibits.findIndex(exhibit => exhibit.id === edit.after);
        if (edit.exhibit?.type !== "retraction") report("Supply a retraction exhibit to append.");
        else if (edit.after !== undefined && anchor < 0) {
          report(`Cannot place the retraction after "${edit.after}". Choose an existing exhibit id.`);
        } else exhibits.splice(anchor + 1, 0, structuredClone(edit.exhibit));
        break;
      }
      case "change-basis":
        if (exhibits[index]?.type !== "statement") {
          report(`Cannot change the basis of exhibit "${edit.exhibitId}". Choose an existing statement.`);
        } else {
          exhibits[index].basis = structuredClone(edit.basis);
          if (edit.text !== undefined) exhibits[index].text = structuredClone(edit.text);
        }
        break;
      case "insert": {
        const anchor = exhibits.findIndex(exhibit => exhibit.id === edit.after);
        if (!variant) report("Insertion is available in authored variants.");
        else if (anchor < 0) report(`Cannot insert after "${edit.after}". Choose an existing exhibit id.`);
        else if (!edit.exhibit || typeof edit.exhibit !== "object" || Array.isArray(edit.exhibit)) {
          report("Supply an exhibit object to insert.");
        }
        else exhibits.splice(anchor + 1, 0, structuredClone(edit.exhibit));
        break;
      }
      default:
        report(`Unknown edit type "${edit?.type}". Use remove, retract or change-basis${variant ? ", or insert" : ""}.`);
    }
  }
  if (errors.length) return { case: null, errors };
  errors.push(...validateCase(result));
  if (errors.length) return { case: null, errors };

  const previousSources = new Set(caseData.exhibits.filter(exhibit => exhibit.type === "record").map(exhibit => exhibit.sourceId));
  const currentSources = new Set(exhibits.filter(exhibit => exhibit.type === "record").map(exhibit => exhibit.sourceId));
  for (const exhibit of exhibits) {
    const source = exhibit.basis?.sourceId;
    if (previousSources.has(source) && !currentSources.has(source)) {
      report(`Exhibit ${exhibit.id} still cites removed source "${source}". Restore the record, change the basis or remove the observation.`);
    }
  }

  return { case: errors.length ? null : result, errors };
}

/** An ad hoc replay has no answer key. */
export function fork(caseData, edits) {
  return applyEdits(caseData, edits, null);
}

/** Construct and validate the hypothetical case with its own answer key. */
export function materializeVariant(caseData, variantId) {
  const variant = caseData.variants?.find(candidate => candidate.id === variantId);
  if (!variant) return { case: null, errors: [`${caseData.id}: Unknown variant "${variantId}".`] };

  const result = applyEdits(caseData, variant.edits, variant);
  return {
    case: result.case,
    errors: result.errors.map(error => error.startsWith(`${caseData.id} / variant ${variantId}:`)
      ? error : `${caseData.id} variant ${variantId}: ${error}`),
  };
}
