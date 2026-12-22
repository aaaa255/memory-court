import { caseRecord, courtState, noCase, planOpenCase, planReplay, planWhatIf } from "../agent/court.js";
import { checkSharedSource, findPair, noMap } from "../agent/shared-source.js";
import { weighEvidence } from "../agent/weigh.js";
import { App } from "./app.js";
import { drawing } from "./components/pictogram.js";
import { links, partners } from "./config.js";
import { loadAgentWeb, loadLibrary, problemText } from "./data.js";
import { button, h } from "./dom.js";
import { caseText, language, translate } from "./i18n.js";
import { locales } from "./locales/index.js";
import { parseRoute, webHref } from "./router.js";
import { caseView } from "./views/case.js";
import { docketView } from "./views/docket.js";
import { homeView } from "./views/home.js";
import { judgesView } from "./views/judges.js";
import { notFoundView } from "./views/not-found.js";
import { webView } from "./views/web.js";

const main = document.querySelector("#main-content");
const header = document.querySelector("#site-header");
const footer = document.querySelector("#site-footer");
const skip = document.querySelector(".skip-link");
const assistant = document.querySelector("#assistant");
const storedKey = "memory-court.locale";
const clerkKey = "memory-court.clerk";
const local = location.protocol === "file:";
const pages = { home: "#/", docket: "#/docket", judges: "#/judges", web: "#/web" };
// The widest screen the clerk's panel covers whole: its width in styles.css.
const phone = matchMedia("(width <= 30rem)");
let library;
let failure;
let activeView;
let locale = "en";
let clerkLoad;
let web;
let webFailed = false;
let webLoad;
let markReady;
const ready = new Promise(resolve => {
  markReady = resolve;
});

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
}

// The Clerk button's name says what pressing it does, and keeps the visible word "Clerk". Agent checkers press a
// button named for a chat to open one, so while the panel is open the button must not read as one: a checker would
// press it again while the runtime loads, and close the panel.
function clerkToggleName(copy, open) {
  return copy(open ? "clerkClose" : "clerkTitle");
}

// On a phone the open panel covers the page, so the page behind it takes no focus and is not read out.
function coverPage() {
  for (const part of [skip, header, main, footer]) part.inert = phone.matches && !assistant.hidden;
}

// The clerk's panel sits beside the page. Its script, and the assistant runtime, load the first time it opens.
function setClerkOpen(open, { focus = false } = {}) {
  assistant.hidden = !open;
  document.body.classList.toggle("clerk-open", open);
  coverPage();
  const toggle = header.querySelector(".clerk-toggle");
  toggle?.setAttribute("aria-expanded", String(open));
  toggle?.setAttribute("aria-label", clerkToggleName(language(locale), open));
  try {
    sessionStorage.setItem(clerkKey, open ? "open" : "");
  } catch {
    // The panel just starts closed on the next visit.
  }
  if (open) {
    clerkLoad ??= loadClerk();
    if (focus) assistant.querySelector("#assistant-heading").focus();
  } else if (focus) {
    toggle?.focus();
  }
}

// Load the clerk's script, which boots the assistant runtime. The status line says it is connecting until site.js
// reports how the boot went.
function loadClerk() {
  const status = assistant.querySelector("#assistant-status");
  status.textContent = language(locale)("clerkConnecting");
  return import("../../site.js").catch(error => {
    status.textContent = language(locale)("clerkFailed");
    console.error("The clerk could not load", error);
  });
}

function renderClerk(copy) {
  assistant.querySelector("#assistant-heading").textContent = copy("clerkTitle");
  writeClerkNote(assistant.querySelector(".assistant__note"), copy);
  // Once the clerk has loaded, site.js writes the status line and the greeting. Have it write them again in this
  // language, or say again in this language that the clerk could not load.
  clerkLoad?.then(clerk => {
    if (clerk) clerk.AssistantMount.relabel();
    else assistant.querySelector("#assistant-status").textContent = copy("clerkFailed");
  });
  const close = assistant.querySelector(".assistant__close");
  close.setAttribute("aria-label", copy("clerkClose"));
  close.title = copy("clerkClose");
}

/**
 * Write the clerk's note, whose {partner1} and {partner2} become links to the partner sites' pages. They open in a new
 * tab, so the clerk's chat stays open here.
 */
function writeClerkNote(note, copy) {
  const marks = Object.fromEntries(partners.map((site, index) => ["partner" + (index + 1), `\u0000${index}\u0000`]));
  note.replaceChildren(...copy("clerkNote", marks).split("\u0000").map((part, index) => {
    if (index % 2 === 0) return part;
    const site = partners[Number(part)];
    return h("a", { href: site.page, target: "_blank", rel: "noopener" }, site.name);
  }));
}

// The map of agent sites loads the first time its page opens, and the page draws again once it has, or could not.
function loadWeb() {
  webLoad ??= loadAgentWeb().then(index => {
    web = index;
  }, error => {
    webFailed = true;
    webLoad = undefined;
    console.error("The map of agent sites could not load", error);
  }).then(() => {
    if (parseRoute(location.hash).page === "web") render(undefined, false);
  });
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
      h("a", { href: "#/web", "aria-current": route.page === "web" ? "page" : null }, copy("webNav")),
      h("a", { href: links.contribute }, copy("contributeNav"))),
    h("div", { class: "masthead__tools" },
      button([drawing("clerk"), h("span", {}, copy("clerkOpen"))], () => setClerkOpen(assistant.hidden, { focus: true }), {
        class: "clerk-toggle", "aria-label": clerkToggleName(copy, !assistant.hidden), "aria-controls": "assistant",
        "aria-expanded": String(!assistant.hidden),
      }),
      // One button per language registered in locales/index.js, each named in its own language.
      h("div", { class: "language-toggle", role: "group", "aria-label": copy("language") },
        Object.keys(locales).map((id, index) => [
          index > 0 && h("span", { "aria-hidden": "true" }, "|"),
          button(translate(id, "languageName"), () => {
            setLanguage(id);
            header.querySelector("[aria-pressed='true']")?.focus({ preventScroll: true });
          }, { lang: translate(id, "languageTag"), "aria-pressed": String(locale === id) }),
        ])))));
  footer.replaceChildren(h("div", { class: "page-width footer__inner" }, copy("footer")));
  renderClerk(copy);
}

// `shell` redraws the header and footer too. Finishing the first load leaves them alone, so a language button
// that was just pressed keeps its focus.
function render(snapshot, shell = true) {
  const copy = language(locale);
  const route = parseRoute(location.hash);
  activeView?.dispose?.();
  if (shell) {
    renderShell(copy, route);
    // Opening the agent web page again reads its map again if it could not be read before.
    webFailed = false;
  }
  let title = copy("siteName");

  if (route.page === "home" && !local) {
    activeView = homeView(copy, library?.cases, locale);
  } else if (route.page === "web" && !local) {
    title = copy("webTitle");
    if (web) {
      activeView = webView(web, route, copy, locale);
    } else {
      if (!webFailed) loadWeb();
      activeView = { element: h("div", { class: "page-width page-intro" }, h("h1", {}, copy("webTitle")),
        h("p", { role: webFailed ? "alert" : "status" }, copy(webFailed ? "webError" : "webLoading"))) };
    }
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

// Opens a page the way a link would. pushState fires no hashchange, so the page draws once and focus stays where the
// visitor is, which may be the clerk's chat. Back and Forward still work through hashchange.
function show(href) {
  history.pushState(null, "", href);
  render();
  window.scrollTo(0, 0);
}

const openReplay = () => (parseRoute(location.hash).page === "case" ? activeView?.control ?? null : null);
const notLoaded = () => ({ ok: false, reason: failure ? "The case library could not load." : "The case library is still loading. Try again in a moment." });

/* The page object the clerk's tools call (site-actions.js). Each change checks its input in src/agent/court.js, then
   runs the same view function as the page's own control, and returns what the page shows afterwards. */
App.page = {
  ready,
  caseIds: () => library?.cases.map(item => item.id) ?? [],
  getState: () => courtState({
    cases: library?.cases, page: parseRoute(location.hash).page, locale, replay: openReplay()?.state(),
    comparison: activeView?.comparison?.(),
    problem: failure && problemText(language("en"), failure),
  }),
  readCase({ caseId, timeline, language: chosen = locale }) {
    if (!library) return notLoaded();
    const original = library.cases.find(item => item.id === caseId);
    if (!original) return { ok: false, reason: `There is no case "${caseId}".`, field: "caseId" };
    return caseRecord(original, { timeline, locale: Object.hasOwn(locales, chosen) ? chosen : locale });
  },
  weighEvidence,
  checkSharedSource: args => checkSharedSource(args, loadAgentWeb),
  openCase(args) {
    if (!library) return notLoaded();
    const plan = planOpenCase(library.cases, args);
    if (!plan.ok) return plan;
    show(plan.href);
    return App.page.getState();
  },
  setReplay(args) {
    const control = openReplay();
    const plan = planReplay(control?.state(), args);
    if (!plan.ok) return plan;
    if (plan.sides.left || plan.sides.right) control.setJudges(plan.sides);
    if (plan.step !== undefined) control.moveTo(plan.step);
    return App.page.getState();
  },
  whatIf(args) {
    const control = openReplay();
    const plan = planWhatIf(control?.state(), args);
    if (!plan.ok) return plan;
    const result = control.edit(plan.exhibitId, plan.action, plan.basis);
    return result.ok ? App.page.getState() : result;
  },
  resetWhatIfs() {
    const control = openReplay();
    if (!control) return noCase();
    if (!control.state().edits) return { ok: false, reason: "There are no what-if changes to undo." };
    control.reset();
    return App.page.getState();
  },
  async showPage({ page, language: next, site, other }) {
    if (page === undefined && next === undefined) return { ok: false, reason: "Say which page to show or which language to use." };
    if (page !== undefined && !Object.hasOwn(pages, page)) {
      return { ok: false, reason: `Pages: ${Object.keys(pages).join(", ")}.`, field: "page" };
    }
    if (next !== undefined && !Object.hasOwn(locales, next)) {
      return { ok: false, reason: `Languages: ${Object.keys(locales).join(", ")}.`, field: "language" };
    }
    let href = pages[page];
    if (page === "web") {
      web ??= await loadAgentWeb().catch(() => undefined);
      if (!web) return noMap();
      if (site !== undefined || other !== undefined) {
        const pair = findPair(web, { site, other });
        if (!pair.ok) return pair;
        href = webHref(pair.a, pair.b);
      }
    }
    if (next !== undefined) setLanguage(next);
    if (page !== undefined) show(href);
    return App.page.getState();
  },
};

skip.addEventListener("click", event => {
  event.preventDefault();
  main.focus();
  main.scrollIntoView();
});
window.addEventListener("hashchange", () => {
  render();
  window.scrollTo(0, 0);
  // A visitor typing to the clerk keeps the focus in the chat.
  if (!assistant.contains(document.activeElement)) main.focus({ preventScroll: true });
});
phone.addEventListener("change", coverPage);
assistant.querySelector(".assistant__close").addEventListener("click", () => setClerkOpen(false, { focus: true }));
// Escape closes an agent card the runtime opened in the panel, or else the panel itself.
assistant.addEventListener("keydown", event => {
  if (event.key !== "Escape" || event.defaultPrevented) return;
  event.preventDefault();
  const card = assistant.querySelector("#ns-modal:not([hidden]) .ns-modal-close");
  if (card) card.click();
  else setClerkOpen(false, { focus: true });
});

render();
try {
  // Open the panel again after a reload, or after a provider's sign-in page sends the visitor back.
  if (sessionStorage.getItem(clerkKey) === "open") setClerkOpen(true);
} catch {
  // Storage is off: the panel starts closed.
}
if (!local) {
  try {
    library = await loadLibrary();
  } catch (error) {
    failure = error.problem ?? error.message;
  }
  // The agent web page shows no case, so it keeps the focus and whatever the visitor has opened there.
  if (parseRoute(location.hash).page !== "web") render(undefined, false);
}
markReady();
