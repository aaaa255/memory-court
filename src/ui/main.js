import { links } from "./config.js";
import { loadLibrary, problemText } from "./data.js";
import { button, h } from "./dom.js";
import { caseText, language, translate } from "./i18n.js";
import { locales } from "./locales/index.js";
import { parseRoute } from "./router.js";
import { caseView } from "./views/case.js";
import { docketView } from "./views/docket.js";
import { homeView } from "./views/home.js";
import { judgesView } from "./views/judges.js";
import { notFoundView } from "./views/not-found.js";

const main = document.querySelector("#main-content");
const header = document.querySelector("#site-header");
const footer = document.querySelector("#site-footer");
const skip = document.querySelector(".skip-link");
const storedKey = "memory-court.locale";
const local = location.protocol === "file:";
let library;
let failure;
let activeView;
let locale = "en";

try {
  const stored = localStorage.getItem(storedKey);
  if (stored && Object.hasOwn(locales, stored)) locale = stored;
} catch {
  // Preferences still work when browser storage is disabled.
}

function setLanguage(next) {
  if (next === locale) return;
  const snapshot = activeView?.snapshot?.();
  locale = next;
  try {
    localStorage.setItem(storedKey, next);
  } catch {
    // Keep the new choice for this tab.
  }
  render(snapshot);
  header.querySelector("[aria-pressed='true']")?.focus({ preventScroll: true });
}

function fileHelp(copy) {
  return copy("localHelp", { command: "node scripts/serve.mjs", url: "http://127.0.0.1:8080/" });
}

function diagnostics(copy) {
  const groups = [
    [library?.errors, "caseErrors", "issue-box--error", "errors"],
    [library?.warnings, "caseWarnings", "issue-box--notice", "warnings"],
  ];
  return groups.filter(([items]) => items?.length > 0).map(([items, title, css, field]) =>
    h("details", { class: "page-width issue-box " + css, open: field === "errors" },
      h("summary", {}, copy(title)),
      h("ul", {}, items.map(item => h("li", {}, h("strong", {}, String(item.id)),
        h("ul", {}, item[field].map(message => h("li", {}, problemText(copy, message)))))))));
}

function renderShell(copy, route) {
  document.documentElement.lang = copy("languageTag");
  skip.textContent = copy("skip");
  header.replaceChildren(h("div", { class: "page-width masthead" },
    h("a", { class: "masthead__brand", href: "#/" },
      h("img", { src: "./src/ui/assets/seal.svg", width: 38, height: 38, alt: "" }), copy("siteName")),
    h("nav", { "aria-label": copy("navigation") },
      h("a", { href: "#/docket", "aria-current": route.page === "docket" ? "page" : null }, copy("docketNav")),
      h("a", { href: "#/judges", "aria-current": route.page === "judges" ? "page" : null }, copy("judgesNav")),
      h("a", { href: links.contribute }, copy("contributeNav"))),
    // One button per language registered in locales/index.js, each named in its own language.
    h("div", { class: "language-toggle", role: "group", "aria-label": copy("language") },
      Object.keys(locales).map((id, index) => [
        index > 0 && h("span", { "aria-hidden": "true" }, "|"),
        button(translate(id, "languageName"), () => setLanguage(id), {
          lang: translate(id, "languageTag"), "aria-pressed": String(locale === id),
        }),
      ]))));
  footer.replaceChildren(h("div", { class: "page-width footer__inner" }, copy("footer"),
    links.firstIssues && [" · ", h("a", { href: links.firstIssues }, copy("firstIssues"))]));
}

// `shell` redraws the header and footer too. Finishing the first load leaves them alone, so a language button
// that was just pressed keeps its focus.
function render(snapshot, shell = true) {
  const copy = language(locale);
  const route = parseRoute(location.hash);
  activeView?.dispose?.();
  if (shell) renderShell(copy, route);
  let title = copy("siteName");

  if (route.page === "home" && !local) {
    activeView = homeView(copy, library?.cases, locale);
  } else if (local || failure || !library) {
    activeView = { element: h("div", { class: "page-width page-intro" },
      h("h1", {}, copy("siteName")),
      h("p", { role: local || failure ? "alert" : "status" },
        local ? fileHelp(copy) : failure ? copy("libraryError", { problem: problemText(copy, failure) }) : copy("loading"))) };
  } else if (route.page === "docket") {
    title = copy("docket");
    activeView = docketView(library.cases, locale, copy);
  } else if (route.page === "judges") {
    title = copy("judgesTitle");
    activeView = judgesView(library.cases, locale, copy);
  } else {
    const selected = route.page === "case" && library.cases.find(item => item.id === route.id);
    title = selected ? caseText(selected, locale)(selected.title) : copy("notFoundTitle");
    activeView = selected ? caseView(selected, route, locale, copy, snapshot) : notFoundView(copy);
  }
  document.title = title === copy("siteName") ? title : title + " · " + copy("siteName");
  main.replaceChildren(...diagnostics(copy), activeView.element);
}

skip.addEventListener("click", event => {
  event.preventDefault();
  main.focus();
  main.scrollIntoView();
});
window.addEventListener("hashchange", () => {
  render();
  window.scrollTo(0, 0);
  main.focus({ preventScroll: true });
});

render();
if (!local) {
  try {
    library = await loadLibrary();
  } catch (error) {
    failure = error.problem ?? error.message;
  }
  render(undefined, false);
}
