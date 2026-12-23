import { ERROR_LABEL, judgeInfo, rank, run, score, t } from "../../engine/index.js";
import { tick } from "../components/bench.js";
import { evidenceGraph } from "../components/evidence-graph.js";
import { figure } from "../components/figures.js";
import { icon } from "../components/icons.js";
import { pictogram } from "../components/pictogram.js";
import { verdictStamp } from "../components/stamps.js";
import { links, REPO_URL } from "../config.js";
import { h } from "../dom.js";
import { caseText, textParts, verdictText } from "../i18n.js";
import { buildReplay, DEFAULT_LEFT, DEFAULT_RIGHT } from "../model.js";
import { caseHref } from "../router.js";

/* The judges, best first. On top stands one moment of a case, the first checkpoint that splits them, and under it every
   judge with its verdict on that same evidence, right or wrong. Below its name each has a line on what it goes by and
   its score over all cases; a + opens its full rule and its mistakes. Hovering the moment plays the case up to it. */

// Built-in cases must agree with this judge; the validator checks them against it.
const REFERENCE = "provenance";
const STEP_MS = 190;

// The first checkpoint, in docket order, where at least two judges hold different verdicts.
function splitMoment(cases, judgeIds) {
  for (const caseData of cases) {
    const replays = new Map(judgeIds.map(id => [id, run(caseData, id)]));
    for (const point of caseData.checkpoints) {
      const step = caseData.exhibits.findIndex(exhibit => exhibit.id === point.after);
      const held = new Set(judgeIds.map(id => {
        const verdict = replays.get(id).steps[step]?.verdicts[point.claimId];
        return verdict ? verdict.status + ":" + verdict.valueId : "";
      }));
      if (step < 0 || held.size < 2) continue;
      return {
        caseData, step, exhibit: caseData.exhibits[step],
        claim: caseData.claims.find(claim => claim.id === point.claimId),
        replays, scores: new Map(judgeIds.map(id => [id, score(caseData, replays.get(id))])),
      };
    }
  }
  return null;
}

function scene({ caseData, step, exhibit }, locale, copy) {
  const localized = caseText(caseData, locale);
  const count = step + 1;
  const graph = evidenceGraph(caseData, { model: buildReplay(caseData), end: step, trim: true, width: 620, size: Math.max(34, Math.min(66, 560 / count * .78)), reach: 96, sag: 44 });
  graph.show(step);
  let timer = null;
  const play = () => {
    if (timer !== null || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let current = -1;
    graph.show(current);
    const next = () => {
      current += 1;
      graph.show(current);
      timer = current < step ? setTimeout(next, STEP_MS) : null;
    };
    timer = setTimeout(next, STEP_MS);
  };
  const title = localized(caseData.title);
  const element = h("a", {
    class: "moment", href: caseHref(caseData.id, { step: exhibit.id, left: DEFAULT_LEFT, right: DEFAULT_RIGHT }),
    "aria-label": copy("momentLabel", { case: title, number: step + 1 }), on: { pointerenter: play, focus: play },
  }, graph.svg, h("span", { class: "moment__title", "aria-hidden": "true" }, icon("replay"), title));
  return { element, stop: () => clearTimeout(timer) };
}

function judgeColumn(row, moment, locale, copy) {
  const info = judgeInfo[row.judgeId];
  const mistakes = Object.values(ERROR_LABEL).filter(label => row.errors[label] > 0);
  let verdict = null;
  if (moment) {
    const { claim, exhibit, step } = moment;
    const localized = caseText(moment.caseData, locale);
    const held = moment.replays.get(row.judgeId).steps[step].verdicts[claim.id];
    const mark = moment.scores.get(row.judgeId).checkpoints.find(point => point.exhibitId === exhibit.id && point.claimId === claim.id);
    verdict = h("p", { class: "judge__verdict" },
      h("span", { class: "sr-only" }, [localized(claim.label), held ? verdictText(copy, localized, claim, held) : copy("status.unknown"), mark && copy(mark.correct ? "correct" : "misjudged")].filter(Boolean).join(". ")),
      held && verdictStamp(copy, localized, claim, held, { "aria-hidden": "true" }), mark && tick(mark.correct));
  }
  const bar = h("span", { class: "judge__bar", "aria-hidden": "true" });
  bar.style.setProperty("--share", (row.total ? row.correct / row.total * 100 : 0).toFixed(1) + "%");
  return h("li", { class: "judge" },
    h("span", { class: "judge__face" }, figure("judge", { look: row.judgeId })),
    verdict,
    h("h2", {}, t(info.name, locale)),
    h("p", { class: "judge__creed" }, t(info.creed, locale)),
    h("details", { class: "judge__more" },
      h("summary", {}, h("span", { class: "judge__score numeric" }, h("span", { class: "sr-only" }, copy("scoreBar", row)), bar, h("span", { "aria-hidden": "true" }, row.correct + "/" + row.total)), h("span", { class: "cell__more" }, icon("plus"))),
      h("div", { class: "judge__rule" },
        h("p", {}, t(info.rule, locale)),
        row.judgeId === REFERENCE && h("p", {}, copy("reference"),
          REPO_URL && " ", REPO_URL && h("a", { class: "text-link", href: links.appeal }, copy("fileAppeal"))),
        mistakes.length > 0 && h("ul", { class: "mistakes", "aria-label": copy("mistakes") }, mistakes.map(label =>
          h("li", { title: copy("error." + label + ".detail") }, pictogram(label), copy("error." + label + ".name"), h("strong", { class: "numeric" }, row.errors[label])))))));
}

export function judgesView(cases, locale, copy) {
  const judgeIds = Object.keys(judgeInfo);
  const { rows } = rank(cases, judgeIds, locale);
  const moment = splitMoment(cases, judgeIds);
  const picture = moment && scene(moment, locale, copy);

  return {
    element: h("div", { class: "page-width judges-page" },
      h("h1", { class: "headline" }, textParts(copy, "judgesHeadline", { accent: h("span", { class: "headline__accent" }, copy("judgesHeadlineAccent")) })),
      h("div", { class: "court" }, picture?.element,
        h("ol", { class: "judges", "aria-label": copy("ranking") }, rows.map(row => judgeColumn(row, moment, locale, copy)))),
      h("div", { class: "tools" },
        h("a", { class: "tool", href: links.addJudge }, icon("plus"), h("span", {}, copy("addJudge"))),
        h("a", { class: "tool", href: "#/docket" }, icon("replay"), h("span", {}, copy("docketNav"))))),
    dispose() {
      picture?.stop();
    },
  };
}
