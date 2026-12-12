import { ERROR_LABEL, judgeInfo, rank, run, score, t } from "../../engine/index.js";
import { evidenceGraph } from "../components/evidence-graph.js";
import { judgeMark, pictogram } from "../components/pictogram.js";
import { initialOf } from "../components/stage.js";
import { verdictStamp } from "../components/stamps.js";
import { links, REPO_URL } from "../config.js";
import { h } from "../dom.js";
import { caseText, verdictText } from "../i18n.js";
import { buildReplay, DEFAULT_LEFT, DEFAULT_RIGHT } from "../model.js";
import { caseHref } from "../router.js";

/* The judges, ranked by how many checkpoints they get right across every case. Each card shows the same moment, the
   first checkpoint where the judges disagree, as that judge sees it: the evidence graph with the reports it relies
   on picked out, and its stamp. The score is one dot per checkpoint, hollow and red where the judge was wrong, and
   each kind of mistake gets a small drawing and a count. Hovering or focusing the moment plays the case up to it.
   The one-line creed, drawn next to it, opens to show the full rule. Kinds of mistakes that no judge makes in any
   case yet are offered as work to pick up. */

// Built-in cases must agree with this judge; the validator checks them against it.
const REFERENCE = "provenance";
// The moment is drawn only up to the step itself, with this much room per exhibit, so that the dots stay large on
// a phone; it plays back one exhibit every STEP_MS.
const GAP = 40;
const RADIUS = 13;
const STEP_MS = 170;
// Where to start on a mistake no judge makes yet: a stale value needs a case that replaces a report, and
// over-skepticism needs a judge that refuses too much. Any other mistake starts with the case guide.
const START = {
  [ERROR_LABEL.STALE]: [links.replaceEvidence, "writeCaseFor"],
  [ERROR_LABEL.SKEPTICAL]: [links.addJudge, "addJudgeFor"],
};

function scoreDots(row) {
  return h("div", { class: "score-dots", "aria-hidden": "true" }, Array.from({ length: row.total }, (_, index) => {
    const dot = h("span", { class: "score-dot" + (index < row.correct ? "" : " score-dot--wrong") });
    dot.style.setProperty("--index", index);
    return dot;
  }));
}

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
        model: buildReplay(caseData), replays,
        scores: new Map(judgeIds.map(id => [id, score(caseData, replays.get(id))])),
      };
    }
  }
  return null;
}

function portrait(moment, judgeId, locale, copy) {
  const { caseData, step, exhibit, claim, model } = moment;
  const localized = caseText(caseData, locale);
  const verdict = moment.replays.get(judgeId).steps[step].verdicts[claim.id];
  const mark = moment.scores.get(judgeId).checkpoints.find(point =>
    point.exhibitId === exhibit.id && point.claimId === claim.id);
  const graph = evidenceGraph(caseData, {
    model, end: step, trim: true, width: 2 * (RADIUS + 8) + step * GAP, height: 100, base: 66, radius: RADIUS,
    arc: 38, dip: 21, className: "portrait__graph",
    initial: row => initialOf(localized(row.actor.name)),
  });
  graph.svg.setAttribute("aria-hidden", "true");
  // A judge that relies on nothing because of a retraction is shown looking at the retraction.
  const cited = verdict?.support.length ? verdict.support : exhibit.type === "retraction" ? [exhibit.id] : [];
  const picked = cited.map(id => model.positions.get(id));
  const settle = () => {
    graph.show(step);
    graph.cite(picked);
  };
  settle();
  let timer = null;
  const play = () => {
    if (timer !== null || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let current = -1;
    graph.cite([]);
    graph.show(current);
    const tick = () => {
      current += 1;
      graph.show(current);
      timer = setTimeout(current < step ? tick : () => {
        timer = null;
        settle();
      }, STEP_MS);
    };
    timer = setTimeout(tick, STEP_MS);
  };
  const label = copy("portraitLabel", {
    case: localized(caseData.title), number: step + 1, claim: localized(claim.label),
    verdict: verdict ? verdictText(copy, localized, claim, verdict) : copy("status.unknown"),
    outcome: mark ? copy(mark.correct ? "correct" : "misjudged") : "",
  });
  const element = h("a", {
    class: "portrait", "aria-label": label, title: localized(caseData.title) + " · #" + (step + 1),
    href: caseHref(caseData.id, {
      step: exhibit.id, left: judgeId, right: judgeId === DEFAULT_RIGHT ? DEFAULT_LEFT : DEFAULT_RIGHT,
    }),
    on: { pointerenter: play, focus: play },
  },
  graph.svg,
  h("span", { class: "portrait__step numeric", "aria-hidden": "true" }, "#" + (step + 1),
    h("span", { class: "portrait__go" }, "→")),
  h("span", { class: "portrait__verdict", "aria-hidden": "true" },
    verdict && verdictStamp(copy, localized, claim, verdict),
    mark && h("span", { class: "mark mark--" + (mark.correct ? "right" : "wrong") }, mark.correct ? "✓" : "✗")));
  return { element, stop: () => clearTimeout(timer) };
}

function judgeCard(row, place, order, labels, picture, locale, copy) {
  const info = judgeInfo[row.judgeId];
  const mistakes = labels.filter(label => row.errors[label] > 0);
  const reference = row.judgeId === REFERENCE;
  const element = h("article", { class: "judge-card" },
    h("header", { class: "judge-card__head" },
      h("span", { class: "judge-card__place numeric", "aria-label": copy("rankingPlace") + " " + place }, place),
      h("h2", {}, t(info.name, locale)),
      reference && h("span", { class: "judge-card__badge", title: copy("reference") }, copy("referenceBadge")),
      h("span", { class: "judge-card__score numeric", "aria-label": copy("scoreBar", row) },
        row.correct + "/" + row.total)),
    h("details", { class: "judge-card__rule" },
      h("summary", {}, judgeMark(row.judgeId), t(info.creed, locale),
        h("span", { class: "rule-mark", "aria-hidden": "true" }, "+")),
      h("p", {}, t(info.rule, locale)),
      reference && h("p", {}, copy("reference"),
        REPO_URL && " ", REPO_URL && h("a", { class: "text-link", href: links.appeal }, copy("fileAppeal")))),
    picture?.element,
    scoreDots(row),
    mistakes.length > 0 && h("ul", { class: "mistakes", "aria-label": copy("mistakes") }, mistakes.map(label =>
      h("li", { class: "mistake", title: copy("error." + label + ".detail") }, pictogram(label),
        copy("error." + label + ".name"), h("span", { class: "mistake__count" }, row.errors[label])))));
  element.style.setProperty("--order", order);
  return element;
}

export function judgesView(cases, locale, copy) {
  const judgeIds = Object.keys(judgeInfo);
  const { rows } = rank(cases, judgeIds, locale);
  const moment = splitMoment(cases, judgeIds);
  const pictures = new Map(moment ? rows.map(row => [row.judgeId, portrait(moment, row.judgeId, locale, copy)]) : []);
  const labels = Object.values(ERROR_LABEL);
  const untested = labels.filter(label => label !== ERROR_LABEL.OTHER && rows.every(row => row.errors[label] === 0));
  const places = new Map();
  for (const [index, row] of rows.entries()) {
    if (!places.has(row.correct)) places.set(row.correct, index + 1);
  }

  return { element: h("div", { class: "page-width judges-page" },
    h("header", { class: "page-head" },
      h("h1", {}, copy("judgesTitle")),
      h("span", { class: "page-head__count", "aria-hidden": "true" }, rows.length)),
    h("ol", { class: "judge-list", "aria-label": copy("ranking") }, rows.map((row, order) =>
      h("li", {}, judgeCard(row, places.get(row.correct), order, labels, pictures.get(row.judgeId), locale, copy)))),
    h("div", { class: "judge-extras" },
      h("a", { class: "add-judge", href: links.addJudge },
        h("span", { class: "plus-mark", "aria-hidden": "true" }, "+"), copy("addJudge")),
      untested.length > 0 && h("section", { class: "untested" },
        h("h2", {}, copy("untestedTitle")),
        h("ul", {}, untested.map(label => {
          const name = copy("error." + label + ".name");
          const [href, key] = START[label] ?? [links.writeCase, "writeCaseFor"];
          const action = copy(key, { name });
          return h("li", {}, h("a", { href, title: action, "aria-label": action },
            pictogram(label), name, h("span", { class: "untested__plus", "aria-hidden": "true" }, "+")));
        }))))),
  dispose() {
    for (const picture of pictures.values()) picture.stop();
  } };
}
