import { judgeInfo, t } from "../../engine/index.js";
import { h } from "../dom.js";
import { countText, verdictText } from "../i18n.js";
import { authorFigure, castOf } from "./evidence-graph.js";
import { figure } from "./figures.js";
import { icon } from "./icons.js";
import { pictogram } from "./pictogram.js";
import { decisionStamp, decisionText, verdictStamp } from "./stamps.js";

/* The bench sets two judges side by side. Over each column sits the judge, with a menu of all judges, how many
   checkpoints it got right and wrong so far, and the stamp with its decision. Each claim row then shows what each judge
   holds: the figures it counted, an arrow to their source when several only repeat it, a stamp with the value, and a
   tick or a cross at a checkpoint. A + opens the cell to show the judge's reason and, after a mistake, what kind it was
   and the stamp it should have given. Hovering or focusing a cell picks out the figures it cites on the stage. */

const SIDES = ["left", "right"];

export const tick = right => h("span", { class: "tick" + (right ? "" : " tick--wrong"), "aria-hidden": "true" }, icon(right ? "done" : "close"));

export function bench({ copy, locale, localized, onJudge, onCite }) {
  const reduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const element = h("section", { class: "bench", "aria-label": copy("bench") },
    h("div", { class: "bench__corner", "aria-hidden": "true" }));
  const heads = new Map();
  for (const side of SIDES) {
    const id = "select-" + side;
    const select = h("select", { id, on: { change: event => onJudge(side, event.currentTarget.value) } },
      Object.entries(judgeInfo).map(([judgeId, info]) => h("option", { value: judgeId }, t(info.name, locale))));
    const name = h("span", {});
    const face = h("span", { class: "bench__face" });
    const tally = h("span", { class: "bench__tally numeric", role: "img" });
    const stamp = h("div", { class: "bench__decision" });
    element.append(h("div", { class: "bench__judge bench__judge--" + side }, face,
      h("div", { class: "bench__who" },
        h("div", { class: "pick" }, h("label", { for: id, class: "sr-only" }, copy(side + "Judge")),
          h("span", { class: "pick__shown", "aria-hidden": "true" }, name, icon("open")), select),
        tally),
      stamp));
    heads.set(side, { select, name, face, tally, stamp, decision: undefined });
  }
  let cells = [];
  let cast = new Map();

  function mini(row) {
    const { state } = row.fact;
    return h("span", { class: "mini" + (state === "retracted" ? " is-retracted" : state === "active" ? "" : " is-inactive") }, authorFigure(cast, row));
  }

  function reasons(claim, verdict, checkpoint, text, counts) {
    return h("div", { class: "cell__why" },
      h("p", {}, h("strong", {}, text), counts && " · " + counts),
      // The reason is the judge's text, so it falls back to English rather than to the case's language.
      h("p", {}, t(verdict.note, locale)),
      checkpoint && !checkpoint.correct && h("p", { class: "appeal" }, h("strong", {}, copy("misjudged")),
        h("span", { class: "sr-only" }, " " + copy("shouldBe", { verdict: verdictText(copy, localized, claim, checkpoint.expected) })),
        icon("arrow"), verdictStamp(copy, localized, claim, checkpoint.expected, { "aria-hidden": "true" })),
      checkpoint?.labels.map(label => h("p", { class: "cell__error" }, pictogram(label),
        h("span", {}, h("strong", {}, copy("error." + label + ".name")), " — ", copy("error." + label + ".detail")))),
      checkpoint && h("p", {}, localized(checkpoint.expected.rationale)));
  }

  function cell(side, judgeId, claim, verdict, checkpoint, rows) {
    // Before anybody has said anything about a claim there is nothing to hold.
    if (!verdict || (verdict.status === "unknown" && !checkpoint)) return h("div", { class: "cell cell--empty cell--" + side });
    const text = verdictText(copy, localized, claim, verdict);
    const support = verdict.support.map(id => rows.get(id)).filter(Boolean);
    const dissent = verdict.dissent.map(id => rows.get(id)).filter(Boolean);
    const repeated = verdict.mentionCount > verdict.origins.length;
    // An arrow leads from the reports a judge counted to the sources they repeat, when some only repeat another.
    const rootOf = row => row.fact.rootId ?? row.exhibit.id;
    const roots = support.some(row => rootOf(row) !== row.exhibit.id)
      ? [...new Set(support.map(rootOf))].map(id => rows.get(id)).filter(Boolean) : [];
    const counts = repeated ? countText(copy, verdict.mentionCount, "oneMention", "mentions") + " · "
      + countText(copy, verdict.origins.length, "oneSource", "sources") : "";
    const zh = locale === "zh";
    const outcome = !checkpoint ? "" : checkpoint.correct ? copy("correct")
      : copy("misjudged") + (zh ? "：" : ": ")
        + checkpoint.labels.map(label => copy("error." + label + ".name")).join(zh ? "、" : ", ");
    const cited = [...verdict.support, ...verdict.dissent];
    return h("details", {
      class: "cell cell--" + side,
      on: {
        mouseenter: () => onCite(cited), mouseleave: () => onCite([]),
        focusin: () => onCite(cited), focusout: () => onCite([]),
      },
    },
    h("summary", {
      "aria-label": [t(judgeInfo[judgeId].name, locale), localized(claim.label), text, counts, outcome]
        .filter(Boolean).join(zh ? "。" : ". "),
    },
    support.length > 0 && h("span", { class: "minis", "aria-hidden": "true" }, support.map(mini)),
    roots.length > 0 && icon("arrow"),
    roots.length > 0 && h("span", { class: "minis", "aria-hidden": "true" }, roots.map(mini)),
    dissent.length > 0 && h("span", { class: "minis minis--against", "aria-hidden": "true" }, dissent.map(mini)),
    h("span", { class: "cell__ruling", "aria-hidden": "true" }, verdictStamp(copy, localized, claim, verdict), checkpoint && tick(checkpoint.correct)),
    h("span", { class: "cell__more", "aria-hidden": "true" }, icon("plus"))),
    reasons(claim, verdict, checkpoint, text, counts));
  }

  function update(model, view, state) {
    const rows = new Map(view.rows.map(row => [row.exhibit.id, row]));
    cast = castOf(state.caseData);
    // Verdicts such as "Submit Friday" need more room beside a judge's name than "Hold" does; see styles.css.
    element.classList.toggle("bench--long-verdicts", Boolean(state.caseData.decision)
      && ["go", "hold"].some(decision => decisionText(state.caseData, decision, locale).length > 8));
    for (const side of SIDES) {
      const judgeId = state[side];
      const head = heads.get(side);
      if (head.judgeId !== judgeId) {
        head.judgeId = judgeId;
        head.select.value = judgeId;
        head.name.textContent = t(judgeInfo[judgeId].name, locale);
        head.face.replaceChildren(figure("judge", { look: judgeId }));
        head.face.title = t(judgeInfo[judgeId].creed, locale);
      }
      // The checkpoints the replay has reached so far.
      const passed = model.scores.get(judgeId).checkpoints.filter(point => model.positions.get(point.exhibitId) <= state.step);
      const right = passed.filter(point => point.correct).length;
      head.tally.hidden = passed.length === 0;
      head.tally.setAttribute("aria-label", copy("scoreBar", { correct: right, total: passed.length }));
      head.tally.replaceChildren(...[[true, right], [false, passed.length - right]].filter(([, count]) => count > 0).flatMap(([good, count]) => [tick(good), String(count)]));
      head.stamp.hidden = !state.caseData.decision;
      if (state.caseData.decision) {
        // The stamp lands again only when the judge's decision changes.
        const result = view[side];
        const key = judgeId + ":" + (result?.decision ?? null);
        const stamp = decisionStamp(state.caseData, result, locale);
        if (head.decision !== undefined && head.decision !== key && result?.decision && !reduced()) {
          stamp.animate([{ opacity: 0, scale: 1.6 }, { opacity: 1, scale: 1 }],
            { duration: 260, easing: "cubic-bezier(.3, .6, .4, 1)" });
        }
        head.decision = key;
        head.stamp.replaceChildren(stamp);
      }
    }

    // Cells are rebuilt each step; keep keyboard focus on the same cell.
    const focused = cells.findIndex(item => item.contains(document.activeElement));
    onCite([]);
    for (const item of cells) item.remove();
    cells = state.caseData.claims.flatMap(claim => [
      h("div", { class: "bench__claim" }, localized(claim.label)),
      ...SIDES.map(side => {
        const judgeId = state[side];
        const checkpoint = view.checkpoints(judgeId).find(point => point.claimId === claim.id);
        return cell(side, judgeId, claim, view[side]?.verdicts[claim.id], checkpoint, rows);
      }),
    ]);
    element.append(...cells);
    if (focused >= 0) (cells[focused].querySelector("summary") ?? cells[focused]).focus({ preventScroll: true });
  }

  return { element, update };
}
