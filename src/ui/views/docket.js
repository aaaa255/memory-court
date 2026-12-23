import { evidenceGraph } from "../components/evidence-graph.js";
import { icon } from "../components/icons.js";
import { links } from "../config.js";
import { h } from "../dom.js";
import { caseText, textParts } from "../i18n.js";
import { caseHref } from "../router.js";

/* The replays: one card per case with everybody who speaks in it. As the page opens, each card plays up to the point
   where the most people repeat one source. Hovering or focusing a card shows how the case goes on from there. */

const WIDTH = 440;
const STEP_MS = 260;
const FIRST_MS = 450;
const STAGGER_MS = 260;
const REST_MS = 1800;

function caseCard(caseData, order, locale, moving) {
  const localized = caseText(caseData, locale);
  const count = Math.max(1, caseData.exhibits.length);
  const graph = evidenceGraph(caseData, { width: WIDTH, size: Math.max(28, Math.min(56, WIDTH / count * .8)), reach: 82, sag: 40 });
  let timer = 0;
  let step = -1;
  // Plays on from the step on show to `last`, and calls `then` at the end.
  const play = (last, delay, then) => {
    clearTimeout(timer);
    if (step >= last) return then?.();
    timer = setTimeout(() => {
      graph.show(++step);
      play(last, STEP_MS, then);
    }, delay);
  };
  const rest = () => graph.show(step = graph.peak);
  const goOn = () => {
    if (moving) play(graph.end, 200, () => { timer = setTimeout(rest, REST_MS); });
  };
  if (moving) graph.show(step);
  else rest();

  const element = h("a", { class: "case-card", href: caseHref(caseData.id), on: { pointerenter: goOn, focus: goOn } },
    graph.svg,
    h("span", { class: "case-card__foot" },
      h("h2", {}, localized(caseData.title)),
      h("span", { class: "case-card__go", "aria-hidden": "true" }, icon("play"))),
    h("span", { class: "sr-only" }, localized(caseData.summary)));
  return { element, open: delay => { if (moving) play(graph.peak, delay); }, stop: () => clearTimeout(timer) };
}

export function docketView(cases, locale, copy) {
  const moving = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const cards = cases.map((caseData, order) => caseCard(caseData, order, locale, moving));
  cards.forEach((item, order) => item.open(FIRST_MS + order * STAGGER_MS));
  return {
    element: h("div", { class: "page-width docket-page" },
      h("h1", { class: "headline" }, textParts(copy, "docketTitle", { accent: h("span", { class: "headline__accent" }, copy("docketTitleAccent")) })),
      h("ol", { class: "case-list" }, cards.map(item => h("li", {}, item.element))),
      h("div", { class: "tools" },
        h("a", { class: "tool", href: links.writeCase, title: copy("contributeText") }, icon("plus"), h("span", {}, copy("writeCase"))),
        h("a", { class: "tool", href: "#/judges" }, icon("scales"), h("span", {}, copy("judgesNav"))))),
    dispose() {
      for (const item of cards) item.stop();
    },
  };
}
