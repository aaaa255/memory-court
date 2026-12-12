import { STATUS } from "./model.js";

export function decide(caseData, verdicts) {
  const { decision, claims } = caseData;
  if (!decision) return null;

  const claimsById = new Map(claims.map(claim => [claim.id, claim]));
  const ready = decision.requires.every(({ claimId, valueId }) => {
    const claim = claimsById.get(claimId);
    const verdict = Object.hasOwn(verdicts, claimId) ? verdicts[claimId] : undefined;
    return claim && verdict?.status === STATUS.ESTABLISHED && verdict.valueId === valueId
      && verdict.scope === claim.scope && (decision.scope === undefined || decision.scope === claim.scope);
  });
  return ready ? "go" : "hold";
}
