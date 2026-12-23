import { claimsFrom, newVoice } from "../agent/counter.js";
import { caseRecord, courtState, noCase, planOpenCase, planReplay, planWhatIf } from "../agent/court.js";
import { checkSharedSource, findPair, noMap } from "../agent/shared-source.js";
import { weighEvidence } from "../agent/weigh.js";
import { App } from "./app.js";
import { arrangePanel, clerkPrompts } from "./components/clerk-panel.js";
import { clerkScene } from "./components/clerk-scene.js";
import { figure } from "./components/figures.js";
import { icon } from "./components/icons.js";
import { links, partners } from "./config.js";
import { loadAgentWeb, loadLibrary, problemText } from "./data.js";
import { button, h } from "./dom.js";
import { caseText, language, textParts, translate } from "./i18n.js";
import { locales } from "./locales/index.js";
import { parseRoute, webHref } from "./router.js";
import { agentsView } from "./views/agents.js";
import { caseView } from "./views/case.js";
import { countView } from "./views/count.js";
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
const agentApp = document.querySelector("#agent-app");
const storedKey = "memory-court.locale";
const clerkKey = "memory-court.clerk";
const local = location.protocol === "file:";
const pages = { home: "#/", count: "#/count", web: "#/web", docket: "#/docket", judges: "#/judges", agents: "#/agents" };
// Their links in the header, each with an icon and a name.
const NAV = [["home", "home", "homeNav"], ["count", "count", "countNav"], ["web", "map", "webNav"], ["docket", "replay", "docketNav"], ["judges", "scales", "judgesNav"], ["agents", "plug", "agentNav"]];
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
// What the visitor has put in the home page's box and in the counter. It stays while they look at another page or
// switch languages.
const heard = {};
const counted = {};
let markReady;
const ready = new Promise(resolve => {
  markReady = resolve;
});

try {
  // Every visit opens in English. Another choice lasts as long as the tab.
  const stored = sessionStorage.getItem(storedKey);
  if (stored && Object.hasOwn(locales, stored)) locale = stored;
} catch {
  // Preferences still work when browser storage is disabled.
}

function setLanguage(next) {
  if (next === locale) return;
  const snapshot = activeView?.snapshot?.();
  locale = next;
  try {
    sessionStorage.setItem(storedKey, next);
  } catch {
    // Keep the new choice for this tab.
  }
  render(snapshot);
}

// The clerk's button: its name says what pressing it does, and holds the word it shows. Agent checkers press a button
// named for a chat to open one, so while the panel is open the button must not read as one: a checker would press it
// again while the runtime loads, and close the panel. Nor may it show the word "close", or a checker takes the header
// for a question, answers it, and closes the panel that way.
function nameClerkToggle(toggle, copy, open) {
  toggle.setAttribute("aria-label", copy(open ? "clerkClose" : "clerkTitle"));
  toggle.querySelector("span").replaceChildren(copy(open ? "clerkName" : "clerkTitle"));
  toggle.setAttribute("aria-expanded", String(open));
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
  if (toggle) nameClerkToggle(toggle, language(locale), open);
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

// Opens the clerk where the visitor can write to it. A question from the home page's box waits there for them to send
// it. Without a key the panel starts at the top, which says how to connect one.
function askClerk(question = "") {
  setClerkOpen(true, { focus: true });
  clerkLoad.then(clerk => {
    const engine = clerk?.AssistantMount.engine;
    const field = assistant.querySelector("#ns-input");
    if (!engine || !field) return;
    if (question) field.value = question;
    if (!clerk.AssistantMount.needsKey(engine)) field.focus();
  });
}

// The parts of the panel that the page draws around the runtime's chat: the picture, what it means, and some questions.
const scene = clerkScene(partners, () => {
  const settings = agentApp.querySelector("details.ns-settings");
  if (!settings) return;
  settings.open = true;
  agentApp.querySelector("#ns-key").focus();
});
const limits = h("ul", { class: "limits assistant__limits" });
const help = h("details", { class: "legend" });
let prompts = null;
assistant.querySelector(".assistant__close").before(help);
assistant.querySelector(".assistant__bar").after(scene.element, limits);

// Load the clerk's script, which boots the assistant runtime. The status line says it is connecting until site.js
// reports how the boot went.
function loadClerk() {
  const status = assistant.querySelector("#assistant-status");
  status.textContent = language(locale)("clerkConnecting");
  return import("../../site.js").then(clerk => {
    const { AssistantMount } = clerk;
    assistant.dataset.state = AssistantMount.state;
    if (!AssistantMount.engine) return clerk;
    arrangePanel(agentApp, AssistantMount.needsKey(AssistantMount.engine));
    AssistantMount.show(scene);
    prompts = clerkPrompts(agentApp);
    prompts.label(language(locale));
    agentApp.querySelector(".ns-inputbar").before(prompts.element);
    return clerk;
  }).catch(error => {
    status.textContent = language(locale)("clerkFailed");
    console.error("The clerk could not load", error);
  });
}

function renderClerk(copy) {
  assistant.querySelector("#assistant-heading").textContent = copy("clerkTitle");
  scene.label(copy);
  limits.replaceChildren(...[["key", "clerkOwnKey"], ["lock", "clerkAgree"]].map(([sign, text]) => h("li", {}, icon(sign), copy(text))));
  // The partner sites' names link to their pages, in a new tab, so the clerk's chat stays open here.
  help.replaceChildren(h("summary", { "aria-label": copy("clerkHelp"), title: copy("clerkHelp") }, icon("ask")),
    h("div", { class: "legend__panel" }, h("p", {}, textParts(copy, "clerkNote", Object.fromEntries(partners.map((site, index) =>
      ["partner" + (index + 1), h("a", { href: site.page, target: "_blank", rel: "noopener" }, site.name)]))))));
  assistant.querySelector(".assistant__under > summary").replaceChildren(icon("code"), copy("clerkUnder"));
  prompts?.label(copy);
  // Once the clerk has loaded, site.js writes the status line and the greeting. Have it write them again in this
  // language, or say again in this language that the clerk could not load.
  clerkLoad?.then(clerk => {
    if (clerk) clerk.AssistantMount.relabel();
    else assistant.querySelector("#assistant-status").textContent = copy("clerkFailed");
  });
  const close = assistant.querySelector(".assistant__close");
  close.replaceChildren(icon("close"));
  close.setAttribute("aria-label", copy("clerkClose"));
  close.title = copy("clerkClose");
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
  return webLoad;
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

// A case is one of the replays, so its page marks their link too.
function navLink(route, [page, sign, name], copy) {
  const here = route.page === page ? "page" : route.page === "case" && page === "docket" ? "true" : null;
  // The house says enough by itself.
  const text = h("span", page === "home" ? { class: "sr-only" } : {}, copy(name));
  return h("a", { href: pages[page], "aria-current": here, title: page === "home" ? copy(name) : null }, icon(sign), text);
}

function renderShell(copy, route) {
  document.documentElement.lang = copy("languageTag");
  skip.textContent = copy("skip");
  header.replaceChildren(h("div", { class: "page-width masthead" },
    h("a", { class: "masthead__brand", href: "#/" }, figure("clerk"), copy("siteName")),
    h("nav", { "aria-label": copy("navigation") }, NAV.map(entry => navLink(route, entry, copy))),
    h("div", { class: "masthead__tools" },
      button([figure("clerk"), h("span", {})], () => setClerkOpen(assistant.hidden, { focus: true }), {
        class: "clerk-toggle", "aria-controls": "assistant",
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
  nameClerkToggle(header.querySelector(".clerk-toggle"), copy, !assistant.hidden);
  footer.replaceChildren(h("div", { class: "page-width footer__inner" },
    h("a", { class: "footer__link", href: links.contribute }, icon("code"), h("span", {}, copy("contributeNav"))),
    h("p", {}, copy("footer"))));
  renderClerk(copy);
}

const problemPage = (title, text) => h("div", { class: "page-width page-intro" }, h("h1", { class: "headline" }, title), h("p", { role: "alert" }, text));
// The same three dots that index.html shows before this script runs.
const waiting = label => h("div", { class: "page-width boot" }, h("p", { class: "boot__dots", role: "status", "aria-label": label }, h("span"), h("span"), h("span")));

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
    activeView = homeView(copy, heard, { count: countHeard, openClerk: askClerk });
  } else if (route.page === "count" && !local) {
    title = copy("countNav");
    activeView = countView(copy, counted, () => {
      show(pages.home);
      activeView.box.text.focus();
    });
  } else if (route.page === "agents" && !local) {
    title = copy("agentNav");
    activeView = agentsView(copy, locale, {
      loadWeb: () => Promise.resolve(web ? null : loadWeb()).then(() => web ?? null),
      loadCases: () => ready.then(() => library?.cases ?? null),
    });
  } else if (route.page === "web" && !local) {
    title = copy("webNav");
    if (web) {
      activeView = webView(web, route, copy, locale, snapshot);
    } else {
      if (!webFailed) loadWeb();
      activeView = { element: webFailed ? problemPage(copy("webNav"), copy("webError")) : waiting(copy("webLoading")) };
    }
  } else if (local || failure) {
    activeView = { element: problemPage(copy("siteName"), local ? fileHelp(copy) : copy("libraryError", { problem: problemText(copy, failure) })) };
  } else if (!library) {
    activeView = { element: waiting(copy("loading")) };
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

// The home page's box: the counter opens with what the box has read, at the first thing the visitor still has to say.
// What the counter held before comes back with its Undo. An empty box opens a counter to fill in by hand.
function countHeard(claims) {
  const blank = () => [newVoice(), newVoice()];
  show(pages.count);
  if (claims.length > 0) activeView.counter.load(claims.map(({ text, voices }) => ({ text, voices: voices.length > 0 ? voices : blank() })));
  else if (!counted.claims) activeView.counter.load([{ text: "", voices: blank() }]);
  if (!activeView.counter.focusOpen()) main.focus({ preventScroll: true });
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
    comparison: activeView?.comparison?.(), counter: activeView?.counter?.digest(),
    problem: failure && problemText(language("en"), failure),
  }),
  readCase({ caseId, timeline, language: chosen = locale }) {
    if (!library) return notLoaded();
    const original = library.cases.find(item => item.id === caseId);
    if (!original) return { ok: false, reason: `There is no case "${caseId}".`, field: "caseId" };
    return caseRecord(original, { timeline, locale: Object.hasOwn(locales, chosen) ? chosen : locale });
  },
  // The counter also draws what the clerk weighs, and the visitor can undo it. The home page opens the counter for that.
  weighEvidence(args) {
    const weighed = weighEvidence(args);
    const claims = weighed.ok ? claimsFrom(args, weighed) : [];
    if (claims.length === 0) return weighed;
    if (parseRoute(location.hash).page === "home") show(pages.count);
    if (!activeView?.counter) return weighed;
    activeView.counter.load(claims);
    return { ...weighed, drawnOnPage: true };
  },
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
  // These pages show no case, so they keep the focus and whatever the visitor has done there.
  // They only gain the notes on cases with problems.
  if (["home", "count", "web", "agents"].includes(parseRoute(location.hash).page)) main.prepend(...diagnostics(language(locale)));
  else render(undefined, false);
}
markReady();
