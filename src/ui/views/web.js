import { compareSites, linkText } from "../../agent/shared-source.js";
import { connection, examplePairs, listedSites } from "../../agent/web-map.js";
import { figure, relationMark } from "../components/figures.js";
import { icon } from "../components/icons.js";
import { PICTURE_MS, siteMap } from "../components/site-map.js";
import { button, h } from "../dom.js";
import { textParts } from "../i18n.js";
import { webHref } from "../router.js";

/* The AI map. Two AIs agree, and it may be one source, since AI sites ask each other. The map has every site in the
   challenge's directory and, by their network files, whom each can ask. Two of them stand in front with what links them
   and what that makes them: one source, or no link found. Their names pick any other site, and so does pressing a robot
   on the map. The examples show the answers there can be. */

const FIRST = "spare-hours";
const SECOND = "deadline-desk";
// How long the whole map shows before the camera goes to the first pair.
const LOOK_MS = 1500;
// The example that shows the same answer as a link's kind.
const EXAMPLE = { asks: "asks", mutual: "asks", shared: "shared", none: "none" };

export function webView(web, route, copy, locale, snapshot) {
  const motion = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const sites = listedSites(web).sort((x, y) => x.label.localeCompare(y.label, locale, { sensitivity: "base" }));
  const examples = examplePairs(web, FIRST, SECOND);
  const [first, second] = examples.asks ?? sites.map(site => site.id);
  const known = id => web.nodes.get(id)?.listed;
  // A link that names no site opens with a pair that shows a link. One that names an unknown site leaves that pick open.
  const start = (id, usual) => (known(id) ? id : id ? null : usual ?? null);
  let a = start(route.a, first);
  let b = start(route.b, second);
  let timer = 0;

  // The name of one of the two, under its robot. The menu of all sites lies unseen over it.
  function picker(side, id, label, onPick) {
    const none = h("option", { value: "", disabled: true }, copy("webPick"));
    const options = sites.map(site => h("option", { value: site.id }, site.label));
    const select = h("select", { id, on: { change: event => onPick(event.currentTarget.value) } }, none, options);
    const name = h("span", {});
    return {
      element: h("div", { class: "pair__site pair__site--" + side },
        h("div", { class: "pick" }, h("label", { for: id, class: "sr-only" }, label), h("span", { class: "pick__shown", "aria-hidden": "true" }, name, icon("open")), select)),
      // The site picked on the other side cannot be picked here too.
      show(value, other) {
        none.hidden = Boolean(value);
        for (const option of [none, ...options]) {
          const own = option.getAttribute("value");
          option.selected = own === (value ?? "");
          if (option !== none) option.disabled = own === other;
        }
        name.textContent = value ? web.nodes.get(value).label : copy("webPick");
      },
    };
  }
  const left = picker("left", "web-first", copy("webFirst"), value => pick(value, b));
  const right = picker("right", "web-second", copy("webSecond"), value => pick(a, value));

  const asking = sites.filter(site => web.asks.get(site.id).length > 0);
  const fact = h("p", { class: "web-fact" }, textParts(copy, "webFact", { count: h("strong", {}, asking.length), total: sites.length }));
  const corner = h("div", { class: "web-card__tools" });
  const map = siteMap(web, { motion, onPick: meet, stands: [left.element, right.element], covered: () => [[fact, corner], [heard, stamp]] });
  // What the picture ends on, said once for each pair.
  const said = h("p", { class: "sr-only web-sentence", "aria-live": "polite" });
  const heard = h("p", { class: "heard pair__heard", "aria-hidden": "true" }, h("span", { class: "heard__faces" }, figure("ai"), figure("ai")), copy("webTwo"));
  let between = h("span");
  let stamp = h("strong");
  const pair = h("div", { class: "pair" }, left.element, between, right.element, heard, stamp);
  const card = h("div", { class: "web-card" }, map.element, fact, corner, pair, said);
  const choices = Object.entries(examples).map(([kind, two]) => ({
    kind,
    element: button([relationMark(kind), h("span", {}, copy("webKind." + kind))], () => pick(...two), { class: "tool" }),
  }));

  let whole = false;
  let onward = null; // goes to the first pair, while the whole map still shows
  const step = button([], () => {
    if (onward) return onward();
    showWhole(!whole);
    map.step(whole);
  }, { class: "round-button web-step" });
  function showWhole(next) {
    whole = next;
    const label = copy(whole ? "webClose" : "webWhole");
    step.setAttribute("aria-label", label);
    step.setAttribute("title", label);
    step.replaceChildren(icon(whole ? "near" : "whole"));
    card.setAttribute("data-view", whole ? "whole" : "pair");
  }

  function draw({ still = false, wait = 0 } = {}) {
    const link = a && b ? connection(web, a, b) : null;
    const finding = link ? linkText(web, link, copy) : copy("webUnknown");
    const linked = link && link.kind !== "none";
    left.show(a, b);
    right.show(b, a);
    for (const { kind, element } of choices) element.setAttribute("aria-pressed", String(kind === EXAMPLE[link?.kind]));
    said.textContent = linked ? finding + " " + copy("webRule") : finding;
    // The arrows say the rest: who asks whom, and the third site that both can ask.
    const word = link?.kind === "mutual" ? "webMutualShort" : link?.kind === "asks" && link.path.length === 2 ? "webAsksShort" : null;
    // New elements, so that they land again for each pair.
    const land = (tag, css, content) => h(tag, { class: css + (motion && !still ? " is-landing" : ""), style: `--wait: ${wait + PICTURE_MS}ms`, "aria-hidden": "true" }, content);
    const old = [between, stamp];
    between = land("span", "pair__link", word ? copy(word) : link?.kind === "none" ? icon("close") : []);
    stamp = land("strong", "decision pair__stamp decision--" + (linked ? "hold" : link ? "go" : "pending"), link ? copy(linked ? "webStampOne" : "webStampNone") : "?");
    old[0].replaceWith(between);
    old[1].replaceWith(stamp);

    const show = () => {
      clearTimeout(timer);
      onward = null;
      map.show({ pair: [a, b], link }, { still });
      showWhole(false);
    };
    if (wait > 0) {
      onward = show;
      showWhole(true);
      timer = setTimeout(show, wait);
    } else show();
  }
  function pick(next, other) {
    a = next;
    b = other;
    if (a && b) history.replaceState(null, "", webHref(a, b));
    draw();
  }
  // A pressed robot meets the site it can ask, or else one that can ask it. One without links meets the site it is
  // compared with already.
  function meet(id) {
    const [asked, asker] = [web.asks.get(id).find(known), web.askedBy.get(id).find(known)];
    if (asked) pick(id, asked);
    else if (asker) pick(asker, id);
    else pick(id, [b, a, first].find(other => other && other !== id));
  }

  const help = h("details", { class: "legend web-help" },
    h("summary", { "aria-label": copy("webHelp"), title: copy("webHelp") }, icon("ask")),
    h("div", { class: "legend__panel" },
      h("p", {}, copy("webHelpText")),
      h("p", {}, h("a", { href: web.directory, target: "_blank", rel: "noopener" },
        copy("webHelpSource", { count: sites.length, date: web.read })))));
  corner.append(step, help);
  draw(snapshot?.done || !motion ? { still: true } : { wait: LOOK_MS });

  return {
    // The comparison on screen, for the clerk: the same data it gets from check_shared_source.
    comparison: () => (a && b ? compareSites(web, a, b) : null),
    // A language switch redraws the page without flying there again.
    snapshot: () => ({ done: true }),
    dispose() {
      clearTimeout(timer);
      map.dispose();
    },
    element: h("div", { class: "page-width web-page" },
      h("h1", { class: "headline" }, textParts(copy, "webTitle", { accent: h("span", { class: "headline__accent" }, copy("webTitleAccent")) })),
      card,
      h("div", { class: "tools" }, choices.map(choice => choice.element))),
  };
}
