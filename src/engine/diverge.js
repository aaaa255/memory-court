/** Compare semantic results at shared exhibits, optionally including evidence details. */
export function diverge(runA, runB, { includeEvidence = false } = {}) {
  const positions = new Map(runB.steps.map((step, index) => [step.exhibitId, index]));
  for (const [stepA, left] of runA.steps.entries()) {
    const stepB = positions.get(left.exhibitId);
    if (stepB === undefined) continue;

    const right = runB.steps[stepB];
    const keys = new Set([...Object.keys(left.verdicts), ...Object.keys(right.verdicts)]);
    const claimIds = [...keys].filter(id => {
      const a = left.verdicts[id];
      const b = right.verdicts[id];
      if (a?.status !== b?.status || a?.valueId !== b?.valueId || a?.scope !== b?.scope) return true;
      return includeEvidence && (
        a?.mentionCount !== b?.mentionCount || !sameList(a?.origins, b?.origins)
        || !sameList(a?.support, b?.support) || !sameList(a?.dissent, b?.dissent)
      );
    });
    const decisionChanged = left.decision !== right.decision;
    if (claimIds.length || decisionChanged) {
      return { exhibitId: left.exhibitId, stepA, stepB, claimIds, decisionChanged };
    }
  }
  return null;
}

function sameList(left = [], right = []) {
  return left.length === right.length && left.every((value, index) => value === right[index]);
}
