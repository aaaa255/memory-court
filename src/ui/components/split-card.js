import { judgeInfo, t } from "../../engine/index.js";
import { h } from "../dom.js";
import { caseText } from "../i18n.js";
import { buildReplay } from "../model.js";
import { caseHref } from "../router.js";
import { decisionText } from "./stamps.js";
import { evidenceGraph } from "./evidence-graph.js";
import { judgeMark } from "./pictogram.js";

/* The cover's preview of a real case: its evidence graph plays up to the step where the left judge first goes
   wrong, each judge's verdict landing as a stamp, holds there, then starts again. At that step a light runs back
   along every report that rests on a withdrawn source; the stamps land when it arrives, and the hold starts then.
   The whole card opens the replay at the step it holds on. */

const STEP_MS = 900;
const HOLD_MS = 5600;

function verdict(caseData, judgeId, locale) {
  const stamp = h("strong", { class: "cover-stamp" });
  const element = h("div", { class: "cover-verdict" },
    h("span", { class: "cover-verdict__judge" }, judgeMark(judgeId), t(judgeInfo[judgeId].name, locale)), stamp);
  let shown;
  return {
    element,
    show(result, animate) {
      const decision = result?.decision ?? null;
      if (decision === shown) return;
      shown = decision;
      stamp.className = "cover-stamp cover-stamp--" + (decision ?? "pending");
      stamp.textContent = decisionText(caseData, decision, locale);
      if (animate && decision) {
        stamp.animate([{ opacity: 0, transform: "scale(1.7)" }, { opacity: 1, transform: "scale(1)" }],
          { duration: 240, easing: "cubic-bezier(.3, .6, .4, 1)" });
      }
    },
  };
}

/** Returns null for a case with no exhibits: there is nothing to preview. */
export function splitCard(caseData, locale, copy) {
  if (caseData.exhibits.length === 0) return null;
  const model = buildReplay(caseData);
  const localized = caseText(caseData, locale);
  const firstError = model.scores.get(model.left).firstError?.exhibitId;
  const graph = evidenceGraph(caseData, {
    model, end: firstError ? model.positions.get(firstError) : undefined, className: "cover-card__graph",
  });
  const { end, views } = graph;
  const title = localized(caseData.title);

  const label = h("span", { class: "cover-card__step numeric" });
  const left = verdict(caseData, model.left, locale);
  const right = verdict(caseData, model.right, locale);
  const element = h("a", {
    class: "cover-card",
    href: caseHref(caseData.id, { step: caseData.exhibits[end].id }),
    "aria-label": copy("coverReplay", { title, number: end + 1 }),
  },
  h("div", { class: "cover-card__head", "aria-hidden": "true" }, h("strong", {}, title), label),
  graph.svg,
  h("div", { class: "cover-card__verdicts", "aria-hidden": "true" }, left.element, right.element));
  graph.svg.setAttribute("aria-hidden", "true");

  let landing = 0;
  // Returns how long the light runs before the stamps land.
  const show = (step, animate) => {
    graph.show(step);
    label.textContent = "#" + (step + 1);
    clearTimeout(landing);
    const land = () => {
      left.show(views[step].left, animate);
      right.show(views[step].right, animate);
    };
    const wait = step === end ? graph.trace(animate) : 0;
    if (wait) landing = setTimeout(land, wait);
    else land();
    return wait;
  };

  let step = 0;
  let timer = 0;
  const advance = () => {
    const tracing = show(step, true);
    const wait = step === end ? tracing + HOLD_MS : STEP_MS;
    step = step === end ? 0 : step + 1;
    timer = setTimeout(advance, wait);
  };
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) show(end, false);
  else advance();
  return { element, dispose: () => { clearTimeout(timer); clearTimeout(landing); graph.clearTrace(); } };
}
