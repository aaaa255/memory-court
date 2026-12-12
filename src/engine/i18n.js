/** Resolve a localized string with the case's default language as fallback. */
export function t(text, locale, defaultLocale = "en") {
  for (const language of [locale, defaultLocale]) {
    if (text && Object.hasOwn(text, language) && typeof text[language] === "string") {
      return text[language];
    }
  }
  return "";
}
