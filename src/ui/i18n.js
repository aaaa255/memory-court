import { t } from "../engine/index.js";
import { locales } from "./locales/index.js";

export function translate(locale, key, values = {}) {
  const dictionary = Object.hasOwn(locales, locale) ? locales[locale] : locales.en;
  const template = Object.hasOwn(dictionary, key) ? dictionary[key] : key;
  return template.replace(/\{(\w+)\}/g, (_, field) => String(values[field] ?? ""));
}

export function language(locale) {
  return (key, values) => translate(locale, key, values);
}

export function caseText(caseData, locale) {
  return text => t(text, locale, caseData.defaultLocale);
}

export function countText(copy, count, singular, plural) {
  return copy(count === 1 ? singular : plural, { count });
}

export function formatExhibitList(numbers, locale) {
  return exhibitListParts(numbers, locale).map(part => part.value).join("");
}

export function exhibitListParts(numbers, locale) {
  const chinese = locale.startsWith("zh");
  const formatter = new Intl.ListFormat(locale, { style: "short", type: chinese ? "conjunction" : "unit" });
  return formatter.formatToParts(numbers).map(part =>
    part.type === "literal" && chinese ? { ...part, value: "、" } : part);
}

export function verdictText(copy, localized, claim, verdict) {
  const status = copy("status." + verdict.status);
  const value = claim.values.find(item => item.id === verdict.valueId);
  return value ? copy("verdictValue", { status, value: localized(value.label) }) : status;
}
