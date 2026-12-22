import { judges } from "./judges/index.js";
import { STATUS } from "./model.js";

const STATUSES = Object.values(STATUS);

/**
 * Checks a judge's answer at one step against the Verdict and Outcome types in model.js, so a judge in progress
 * fails here, naming the exhibit, the claim and the field, instead of somewhere in the leaderboard or the page.
 */
function checkOutcome(outcome, view, step, name) {
  const at = `Judge "${name}" at exhibit ${view.exhibits[step].id}`;
  const fix = "makeVerdict() and judgeClaims() in src/engine/judges/common.js build a complete answer.";
  if (outcome?.verdicts === null || typeof outcome?.verdicts !== "object") {
    throw new TypeError(`${at}: return { verdicts, decision }. ${fix}`);
  }
  const heard = new Set(view.exhibits.slice(0, step + 1).map(exhibit => exhibit.id));
  const cites = ids => Array.isArray(ids) && ids.every(id => heard.has(id));
  for (const claim of view.claims) {
    const verdict = outcome.verdicts[claim.id];
    const problem = verdict === null || typeof verdict !== "object" ? "there is no verdict"
      : !STATUSES.includes(verdict.status) ? `status is ${JSON.stringify(verdict.status)}, not one of ${STATUSES.join(", ")}`
        : verdict.valueId != null && !claim.values.some(value => value.id === verdict.valueId)
          ? `valueId ${JSON.stringify(verdict.valueId)} is neither null nor one of the claim's values`
          : verdict.scope !== claim.scope ? `scope must be the claim's scope, "${claim.scope}"`
            : !cites(verdict.support) ? "support must list the IDs of exhibits heard by this step"
              : !cites(verdict.dissent) ? "dissent must list the IDs of exhibits heard by this step"
                : !Array.isArray(verdict.origins) ? "origins must be an array of origin names"
                  : !Number.isInteger(verdict.mentionCount) ? "mentionCount must be a whole number"
                    : typeof verdict.note?.en !== "string" || !verdict.note.en.trim()
                      ? "note must give the reason in English at least, such as { en: \"...\" }"
                      : null;
    if (problem) throw new TypeError(`${at}, claim "${claim.id}": ${problem}. ${fix}`);
  }
  // Like decide() in src/engine/decision.js: "go" or "hold" when the case asks for a decision, otherwise null.
  if (view.decision ? !["go", "hold"].includes(outcome.decision) : outcome.decision != null) {
    throw new TypeError(view.decision
      ? `${at}: decision must be "go" or "hold", because this case asks for a decision. ${fix}`
      : `${at}: decision must be null, because this case asks for no decision. ${fix}`);
  }
}

/** Project the public fields of a validated case. */
export function publicView(caseData) {
  const { schemaVersion, id, defaultLocale, title, summary, tags, actors, claims, exhibits, decision } = caseData;
  const view = { schemaVersion, id, defaultLocale, title, summary, tags, actors, claims, exhibits };
  if (decision) view.decision = decision;
  return structuredClone(view);
}

// A judge may leave out a value or a decision it does not have. The rest of the engine reads both as null.
function complete(outcome, view) {
  const verdicts = Object.fromEntries(view.claims.map(({ id }) => {
    const verdict = outcome.verdicts[id];
    return [id, { ...verdict, valueId: verdict.valueId ?? null }];
  }));
  return { ...outcome, verdicts, decision: outcome.decision ?? null };
}

/** Run a registered judge, or a custom pure judge, with one public prefix at a time. */
export function run(caseData, judgeId) {
  const judge = typeof judgeId === "function" ? judgeId
    : Object.hasOwn(judges, judgeId) ? judges[judgeId] : undefined;
  if (!judge) throw new RangeError(`Unknown judge "${judgeId}". Choose ${Object.keys(judges).join(", ")}.`);

  const name = typeof judgeId === "function" ? judgeId.name || "custom judge" : judgeId;
  const view = publicView(caseData);
  const steps = view.exhibits.map((exhibit, step) => {
    const prefix = { ...view, exhibits: view.exhibits.slice(0, step + 1) };
    const outcome = judge(structuredClone(prefix), step);
    checkOutcome(outcome, view, step, name);
    return { ...complete(outcome, view), exhibitId: exhibit.id };
  });
  return { steps };
}
