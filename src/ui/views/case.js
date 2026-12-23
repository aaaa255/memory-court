import { fork, judgeInfo, t } from "../../engine/index.js";
import { bench as benchView } from "../components/bench.js";
import { legend } from "../components/legend.js";
import { stage as stageView } from "../components/stage.js";
import { icon } from "../components/icons.js";
import { button, h } from "../dom.js";
import { caseText, countText, translate, verdictText } from "../i18n.js";
import { buildReplay, exhibitNumber, replayOptions, stepView, timeline, whatIfEdits } from "../model.js";

function retainedStep(previous, current, step) {
  const positions = new Map(current.exhibits.map((exhibit, index) => [exhibit.id, index]));
  for (let index = step; index >= 0; index--) {
    const position = positions.get(previous.exhibits[index]?.id);
    if (position !== undefined) return position;
  }
  return current.exhibits.length ? 0 : -1;
}

/* The replay page: the stage, where the people and robots of the case speak one after another, above the bench with two
   judges side by side. The buttons under them switch between the case and its variants, and undo a visitor's what-ifs.
   Explanations open on demand inside the bench, and a "?" opens a legend of the marks, so the page itself stays mostly
   pictures. */
export function caseView(original, route, locale, copy, snapshot) {
  const initial = replayOptions(original, route);
  const state = {
    timeline: initial.timeline,
    caseData: initial.timeline.case,
    left: initial.left, right: initial.right, step: initial.step,
    edits: 0, error: [], changed: [],
    ...snapshot,
    playing: false,
  };
  const localized = caseText(original, locale);
  let model;
  let timer;
  let frame;

  const live = h("p", { class: "sr-only", "aria-live": "polite", "aria-atomic": "true" });
  const choices = h("div", { class: "tools__examples", role: "group", "aria-label": copy("timelines") });
  const whatIf = button([], () => switchTimeline(state.timeline.id), { class: "tool tool--main", hidden: true });
  const errors = h("div", { class: "issue-box", role: "alert", hidden: true });

  const stage = stageView({
    copy, locale, localized, help: legend(copy),
    onStep: moveTo,
    onPrevious: () => moveTo(state.step - 1),
    onNext: () => moveTo(state.step + 1),
    onPlay: togglePlay,
    // The menu's own choice moves focus to the changed exhibit. edit() itself moves no focus, because the assistant
    // calls it while the visitor may be typing in the chat.
    onEdit: (id, action, basis) => {
      if (edit(id, action, basis).ok) stage.focusCurrent();
    },
    onMenuOpen: pause,
  });
  const bench = benchView({
    copy, locale, localized,
    onJudge: (side, judgeId) => setJudges({ [side]: judgeId }),
    onCite: ids => stage.cite(ids),
  });

  const variantButtons = new Map([
    [null, copy("original")], ...(original.variants ?? []).map(variant => [variant.id, localized(variant.label)]),
  ].map(([id, label]) => [id, button([icon(id ? "fork" : "play"), h("span", {}, label)], () => switchTimeline(id), { class: "tool" })]));
  choices.append(...variantButtons.values());

  const element = h("article", { class: "page-width replay-page" },
    h("h1", { class: "headline headline--case" }, localized(original.title)),
    errors, live, h("div", { class: "court" }, stage.element, bench.element),
    h("div", { class: "tools" }, choices, whatIf,
      h("a", { class: "tool", href: "#/docket" }, icon("replay"), h("span", {}, copy("docketNav")))));

  function resetTimer() {
    clearTimeout(timer);
  }

  function moveTo(index) {
    const last = state.caseData.exhibits.length - 1;
    state.step = last < 0 ? -1 : Math.max(0, Math.min(last, index));
    if (state.step >= last) state.playing = false;
    draw();
    schedule();
  }

  function schedule() {
    resetTimer();
    if (!state.playing) return;
    const current = state.caseData.exhibits[state.step];
    const firstError = model.markers.get(current?.id)?.firstErrors.length > 0;
    timer = setTimeout(() => moveTo(state.step + 1), firstError ? 2500 : 1400);
  }

  function togglePlay() {
    const last = state.caseData.exhibits.length - 1;
    if (last < 1) return;
    state.playing = !state.playing;
    if (state.playing && state.step === last) moveTo(0);
    else stage.setPlaying(state.playing);
    schedule();
  }

  function pause() {
    if (!state.playing) return;
    state.playing = false;
    stage.setPlaying(false);
    resetTimer();
  }

  function setJudges({ left = state.left, right = state.right }) {
    Object.assign(state, { left, right });
    resetTimer();
    rebuild();
    schedule();
  }

  function switchTimeline(id) {
    const selected = timeline(original, id);
    const step = retainedStep(state.caseData, selected.case, state.step);
    Object.assign(state, {
      timeline: selected, caseData: selected.case, edits: 0, error: [], step, playing: false, changed: [],
    });
    resetTimer();
    rebuild();
  }

  function showError() {
    errors.hidden = state.error.length === 0;
    errors.replaceChildren(...(state.error.length ? [
      h("strong", {}, copy("editError")),
      h("ul", {}, state.error.map(message => h("li", {}, message))),
    ] : []));
  }

  // Returns { ok: true }, or { ok: false, reason } while the page shows the same reason.
  function edit(id, action, basis) {
    const edits = whatIfEdits(model, state.step, id, action, (language, values) => translate(language,
      "hypotheticalRetraction", { actor: t(values.actor.name, language, original.defaultLocale), number: values.number }), basis);
    if (!edits.length) return { ok: false, reason: copy("editNotOffered") };
    const result = fork(state.caseData, edits);
    state.error = result.errors;
    if (!result.case) {
      showError();
      return { ok: false, reason: result.errors.join(" ") };
    }
    const step = action === "retract"
      ? result.case.exhibits.findIndex(exhibit => exhibit.id === edits[0].exhibit.id)
      : retainedStep(state.caseData, result.case, state.step);
    const changed = [...state.changed, id];
    if (action === "retract") changed.push(edits[0].exhibit.id);
    Object.assign(state, { caseData: result.case, step, edits: state.edits + 1, changed, playing: false });
    resetTimer();
    rebuild();
    return { ok: true };
  }

  function announce(view) {
    if (!view.current || !view.left || !view.right) {
      live.textContent = copy("noVerdicts");
      return;
    }
    const targeted = view.current.retracts ? state.caseData.exhibits[model.positions.get(view.current.retracts)] : view.current;
    const claim = model.claims.get(targeted?.claimId) ?? state.caseData.claims[0];
    if (!claim) return;
    const summarize = side => copy("judgeVerdict", {
      judge: t(judgeInfo[state[side]].name, locale),
      result: verdictText(copy, localized, claim, view[side].verdicts[claim.id]),
    });
    live.textContent = copy("stepAnnouncement", {
      number: exhibitNumber(model, view.current.id), claim: localized(claim.label),
      left: summarize("left"), right: summarize("right"),
    });
  }

  function draw() {
    const view = stepView(model, state.step);
    // A what-if is told apart from the timeline it started from: the original or the author's variant.
    const baseline = new Map(state.timeline.case.exhibits.map(exhibit => [exhibit.id, exhibit]));
    stage.update(view, state.step, state.playing, new Set(state.changed), id => baseline.get(id));
    bench.update(model, view, state);
    announce(view);
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => stage.reveal());
  }

  function rebuild() {
    model = buildReplay(state.caseData, {
      left: state.left, right: state.right,
      reference: state.edits ? state.timeline.case : state.timeline.id ? original : undefined,
    });
    for (const [id, control] of variantButtons) control.setAttribute("aria-pressed", String(id === state.timeline.id));
    stage.setModel(model, state.step);
    showError();
    whatIf.hidden = state.edits === 0;
    whatIf.replaceChildren(...(state.edits ? [icon("undo"), h("span", {}, countText(copy, state.edits, "whatIfOne", "whatIfCount"))] : []));
    draw();
  }

  function onKey(event) {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
    const target = event.target instanceof Element ? event.target : null;
    // Keys typed in the clerk's panel belong to the chat, not to the replay.
    if (target?.closest("#assistant")) return;
    // Escape folds an open legend or what-if menu and returns focus to its button.
    const menu = event.key === "Escape" && element.querySelector(".legend[open], .what-if[open]");
    if (menu) {
      event.preventDefault();
      menu.open = false;
      menu.querySelector("summary").focus();
      return;
    }
    if (target?.closest("input, select, textarea, [contenteditable], .what-if[open]")) return;
    const actions = {
      ArrowLeft: () => moveTo(state.step - 1), ArrowRight: () => moveTo(state.step + 1),
      Home: () => moveTo(0), End: () => moveTo(state.caseData.exhibits.length - 1),
      " ": togglePlay,
    };
    if (event.key === " " && target?.closest("a, button, summary")) return;
    if (Object.hasOwn(actions, event.key)) {
      event.preventDefault();
      actions[event.key]();
    }
  }

  // A press anywhere outside an open legend or what-if menu folds it.
  function onPress(event) {
    for (const menu of element.querySelectorAll(".legend[open], .what-if[open]")) {
      if (!menu.contains(event.target)) menu.open = false;
    }
  }

  document.addEventListener("keydown", onKey);
  document.addEventListener("pointerdown", onPress);
  rebuild();
  return {
    element,
    snapshot: () => ({ ...state, playing: false }),
    // What the assistant reads and changes. Each change runs the same function as the page's own control and moves
    // no focus.
    control: {
      state: () => ({
        original, model, caseData: state.caseData, timeline: state.timeline.id,
        left: state.left, right: state.right, step: state.step, edits: state.edits, changed: [...state.changed],
      }),
      moveTo(index) {
        pause();
        moveTo(index);
      },
      setJudges,
      // The page offers a what-if only on the exhibit it shows, so move there first, as a visitor would.
      edit(id, action, basis) {
        pause();
        const index = model.positions.get(id);
        if (index === undefined) return { ok: false, reason: copy("editNotOffered") };
        if (index !== state.step) moveTo(index);
        return edit(id, action, basis);
      },
      reset: () => switchTimeline(state.timeline.id),
    },
    dispose() {
      resetTimer();
      cancelAnimationFrame(frame);
      stage.dispose();
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPress);
    },
  };
}
