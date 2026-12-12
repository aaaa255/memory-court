import { evidenceGraph, shape } from "../components/evidence-graph.js";
import { links } from "../config.js";
import { h } from "../dom.js";
import { caseText } from "../i18n.js";
import { caseHref } from "../router.js";

/* The docket: one card per case, pictured by its evidence graph. Each graph plays through once as the page opens
   and again when its card is hovered or focused. The last card invites a new case; on a phone, where that card is
   far down, a small button next to the title does too. */

const WIDTH = 360;
const STEP_MS = 150;
const FIRST_MS = 450;
const STAGGER_MS = 180;

function caseCard(caseData, order, locale, moving) {
  const localized = caseText(caseData, locale);
  const graph = evidenceGraph(caseData, { width: WIDTH, base: 60 });
  let timer = 0;
  let playing = false;

  const play = delay => {
    if (!moving || playing) return;
    playing = true;
    graph.show(-1);
    let step = 0;
    const tick = () => {
      graph.svg.classList.add("is-playing");
      graph.show(step);
      step += 1;
      timer = step <= graph.end ? setTimeout(tick, STEP_MS) : setTimeout(() => {
        playing = false;
        graph.svg.classList.remove("is-playing");
      }, 700);
    };
    timer = setTimeout(tick, delay);
  };
  if (!moving) graph.show(graph.end);

  const element = h("a", {
    class: "case-card", href: caseHref(caseData.id), on: { pointerenter: () => play(160), focus: () => play(160) },
  },
    h("div", { class: "case-card__preview", "aria-hidden": "true" },
      h("span", { class: "case-card__number" }, String(order + 1).padStart(2, "0")), graph.svg),
    h("div", { class: "case-card__foot" },
      h("h2", { class: "case-card__title" }, localized(caseData.title)),
      h("span", { class: "case-card__go", "aria-hidden": "true" }, "→")),
    h("span", { class: "sr-only" }, localized(caseData.summary)));
  element.style.setProperty("--order", order);
  return { element, play, stop: () => clearTimeout(timer) };
}

// Empty dots that fill in on hover: your case goes here.
function addCard(copy, order) {
  const dots = shape("svg", { viewBox: "0 0 " + WIDTH + " 96", class: "graph graph--placeholder" });
  for (let index = 0; index < 5; index++) {
    const dot = shape("circle", { cx: 18 + index * (WIDTH - 36) / 4, cy: 60, r: 6.5, class: "graph-node is-future" });
    dot.style.setProperty("--index", index);
    dots.append(dot);
  }
  const element = h("a", { class: "case-card case-card--add", href: links.writeCase },
    h("div", { class: "case-card__preview", "aria-hidden": "true" }, dots),
    h("div", { class: "case-card__foot" },
      h("strong", { class: "case-card__title" }, copy("writeCase")),
      h("span", { class: "case-card__go", "aria-hidden": "true" }, "+")),
    h("span", { class: "sr-only" }, copy("contributeText")));
  element.style.setProperty("--order", order);
  return element;
}

export function docketView(cases, locale, copy) {
  const moving = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const cards = cases.map((caseData, order) => caseCard(caseData, order, locale, moving));
  cards.forEach((item, order) => item.play(FIRST_MS + order * STAGGER_MS));
  return {
    element: h("div", { class: "page-width docket-page" },
      h("header", { class: "page-head" },
        h("h1", {}, copy("docket")),
        h("span", { class: "page-head__count", "aria-hidden": "true" }, cases.length),
        h("a", { class: "add-judge page-head__add", href: links.writeCase },
          h("span", { class: "plus-mark", "aria-hidden": "true" }, "+"), copy("writeCase"))),
      h("ol", { class: "docket-list" },
        cards.map(item => h("li", {}, item.element)),
        h("li", {}, addCard(copy, cases.length)))),
    dispose() {
      for (const item of cards) item.stop();
    },
  };
}
