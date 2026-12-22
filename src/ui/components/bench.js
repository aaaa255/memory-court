import { judgeInfo, t } from "../../engine/index.js";
import { h } from "../dom.js";
import { countText, verdictText } from "../i18n.js";
import { judgeMark, pictogram } from "./pictogram.js";
import { initialOf } from "./stage.js";
import { decisionStamp, decisionText, verdictStamp } from "./stamps.js";

/* The bench sets two judges side by side. Each column has a judge picker next to the drawing of what that judge
   goes by, the case's checkpoints as dots (filled when the judge got one right, a red ring when it got one wrong,
   faint until the replay reaches it) and the decision stamp. Each claim row then shows what each judge holds: the
   reports it counted, as initials; an arrow to their source when several only repeat it; a stamp with the value;
   and ✓ or ✗ at a checkpoint, with a small drawing for each kind of mistake (on a phone, the drawing alone). A + opens
   the cell to show the judge's reason and, after a mistake, the stamp it should have given. Hovering or focusing a
   cell picks out the reports it cites on the stage. */

const SIDES = ["left", "right"];

function stateClass(row) {
  const { state } = row.fact;
  return state === "retracted" ? " is-retracted"
    : state === "source-inactive" || state === "superseded" ? " is-inactive" : "";
}

export function bench({ copy, locale, localized, onJudge, onCite }) {
  const reduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const element = h("section", { class: "bench", "aria-label": copy("bench") },
    h("div", { class: "bench__corner", "aria-hidden": "true" }));
  const heads = new Map();
  for (const side of SIDES) {
    const id = "select-" + side;
    const select = h("select", { id, on: { change: event => onJudge(side, event.currentTarget.value) } },
      Object.entries(judgeInfo).map(([judgeId, info]) => h("option", { value: judgeId }, t(info.name, locale))));
    const mark = h("span", { class: "bench__mark", "aria-hidden": "true" });
    const dots = h("span", { class: "case-dots", role: "img" });
    const stamp = h("div", { class: "bench__decision" });
    element.append(h("div", { class: "bench__judge bench__judge--" + side },
      h("div", { class: "bench__pick" }, mark, h("label", { for: id, class: "sr-only" }, copy(side + "Judge")), select),
      dots, stamp));
    heads.set(side, { select, mark, dots, stamp, decision: undefined });
  }
  let cells = [];

  function mini(row) {
    return h("span", { class: "mini mini--" + row.actor.kind + " mini--" + row.label + stateClass(row) },
      initialOf(localized(row.actor.name)));
  }

  function reasons(claim, verdict, checkpoint, text, counts) {
    return h("div", { class: "cell__why" },
      h("p", {}, h("strong", {}, text), counts && " · " + counts),
      // The reason is the judge's text, so it falls back to English rather than to the case's language.
      h("p", {}, t(verdict.note, locale)),
      checkpoint && (checkpoint.correct ? h("p", { class: "appeal appeal--correct" }, copy("correct"))
        : h("p", { class: "appeal appeal--wrong" }, h("strong", {}, copy("misjudged")),
          h("span", { class: "sr-only" }, " " + copy("shouldBe", {
            verdict: verdictText(copy, localized, claim, checkpoint.expected),
          })),
          h("span", { class: "appeal__arrow", "aria-hidden": "true" }, "→"),
          verdictStamp(copy, localized, claim, checkpoint.expected, { "aria-hidden": "true" }))),
      checkpoint?.labels.map(label => h("p", { class: "cell__error" }, pictogram(label),
        h("span", {}, h("strong", {}, copy("error." + label + ".name")), " — ", copy("error." + label + ".detail")))),
      checkpoint && h("p", {}, localized(checkpoint.expected.rationale)));
  }

  function cell(side, judgeId, claim, verdict, checkpoint, rows) {
    if (!verdict) return h("div", { class: "cell cell--" + side + " cell--empty" });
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
    support.length > 0 && h("span", { class: "voices", "aria-hidden": "true" }, support.map(mini)),
    roots.length > 0 && h("span", { class: "voices__to", "aria-hidden": "true" }, "→"),
    roots.length > 0 && h("span", { class: "voices voices--source", "aria-hidden": "true" }, roots.map(mini)),
    dissent.length > 0 && h("span", { class: "voices voices--against", "aria-hidden": "true" }, dissent.map(mini)),
    verdictStamp(copy, localized, claim, verdict, { "aria-hidden": "true" }),
    checkpoint && h("span", { class: "mark mark--" + (checkpoint.correct ? "right" : "wrong"), "aria-hidden": "true" },
      checkpoint.correct ? "✓" : "✗"),
    checkpoint && !checkpoint.correct && checkpoint.labels.map(label =>
      h("span", { class: "chip chip--error", "aria-hidden": "true" },
        pictogram(label), h("span", { class: "chip__text" }, copy("error." + label + ".name")))),
    h("span", { class: "rule-mark cell__more", "aria-hidden": "true" }, "+")),
    reasons(claim, verdict, checkpoint, text, counts));
  }

  function update(model, view, state) {
    const rows = new Map(view.rows.map(row => [row.exhibit.id, row]));
    // Verdicts such as "Submit Friday" need more room beside a judge's name than "Hold" does; see styles.css.
    element.classList.toggle("bench--long-verdicts", Boolean(state.caseData.decision)
      && ["go", "hold"].some(decision => decisionText(state.caseData, decision, locale).length > 8));
    for (const side of SIDES) {
      const judgeId = state[side];
      const head = heads.get(side);
      head.select.value = judgeId;
      head.mark.replaceChildren(...[judgeMark(judgeId)].filter(Boolean));
      head.mark.title = t(judgeInfo[judgeId].creed, locale);
      const score = model.scores.get(judgeId);
      const points = [...score.checkpoints].sort((a, b) =>
        model.positions.get(a.exhibitId) - model.positions.get(b.exhibitId));
      head.dots.hidden = points.length === 0;
      head.dots.setAttribute("aria-label", copy("scoreBar", score));
      head.dots.replaceChildren(...points.map(point => h("span", {
        class: "case-dot" + (model.positions.get(point.exhibitId) > state.step ? " is-pending"
          : point.correct ? "" : " is-wrong"),
      })));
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
