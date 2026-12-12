import { t } from "../../engine/index.js";
import { h } from "../dom.js";
import { verdictText } from "../i18n.js";

/* The court's stamps. A decision stamp says what a judge would do with the case (ink for go, red for hold, a dashed
   blank before it can decide). A verdict stamp says what a judge holds about one claim: solid when established,
   dashed when unverified, red when contested and struck through when withdrawn. */

export function decisionText(caseData, decision, locale) {
  return decision ? t(caseData.decision[decision], locale, caseData.defaultLocale) : "—";
}

export function decisionStamp(caseData, result, locale) {
  const decision = result?.decision ?? null;
  return h("strong", { class: "decision decision--" + (decision ?? "pending") }, decisionText(caseData, decision, locale));
}

/** The stamp for a verdict or an expected verdict; its tooltip spells out the status. */
export function verdictStamp(copy, localized, claim, verdict, attributes = {}) {
  const value = claim.values.find(item => item.id === verdict.valueId);
  return h("span", { class: "stamp stamp--" + verdict.status, title: verdictText(copy, localized, claim, verdict), ...attributes },
    value ? localized(value.label) : copy("status." + verdict.status));
}
