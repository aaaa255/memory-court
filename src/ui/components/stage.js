import { judgeInfo, t } from "../../engine/index.js";
import { button, h } from "../dom.js";
import { exhibitLabel, exhibitNumber } from "../model.js";
import { evidenceGraph } from "./evidence-graph.js";
import { icon } from "./icons.js";
import { whatIfMenu } from "./whatif-menu.js";

/* The replay's stage. Everybody who speaks in the case stands in one row, and arcs under the row lead from each report
   back to its source. The bubble over the current speaker holds what they say, how they know it, and the what-if menu.
   Each figure is a button that steps the replay there. The figures shrink to fit the row, down to MIN px a step; a
   longer row scrolls sideways. */

const MIN = 30;
const REACH = 150;
// From this step width on there is room for a name under each figure.
const NAMED = 80;
// How somebody knows, as an icon.
export const KNOWS = {
  record: "page", observed: "eye", interested: "stake", self: "own", heard: "ear", unstated: "ask", retraction: "undo", note: "more",
};

export function stage({ copy, locale, localized, help, onStep, onPrevious, onNext, onPlay, onEdit, onMenuOpen }) {
  const track = h("div", { class: "stage__track" });
  const rail = h("div", { class: "stage__rail" }, track);
  const bubble = h("div", { class: "say" });
  const note = h("p", { class: "stage__note", hidden: true });
  const empty = h("p", { class: "empty-state", hidden: true }, copy("noExhibits"));
  const position = h("span", { class: "stage__position numeric" });
  const control = (key, name, handler, css) => button(icon(name), handler, { class: "round-button " + css, "aria-label": copy(key), title: copy(key) });
  const previous = control("previous", "back", onPrevious, "stage__step");
  const play = control("play", "play", onPlay, "stage__play");
  const next = control("next", "next", onNext, "stage__step");
  const element = h("section", { class: "stage", "aria-label": copy("timelineLabel") },
    h("div", { class: "stage__say" }, bubble), rail, empty, note,
    h("div", { class: "stage__controls" }, previous, play, next, position), help);

  let model;
  let graph;
  let width = 0;
  let step = 0;
  let nodes = [];
  let shown = null;
  let cited = [];

  function layout() {
    if (!model) return;
    const count = Math.max(1, model.caseData.exhibits.length);
    const wanted = Math.max(Math.floor(rail.clientWidth), count * MIN);
    if (graph && wanted === width) return;
    width = wanted;
    const gap = Math.min(REACH, width / count);
    const size = Math.round(Math.max(27, Math.min(78, gap * .76)));
    const named = gap >= NAMED;
    const old = graph?.svg;
    graph = evidenceGraph(model.caseData, { model, width, size, reach: REACH, foot: named ? 28 : 0, sag: named ? 50 : 36, className: "stage__graph" });
    track.style.width = width + "px";
    track.style.setProperty("--high", graph.height + "px");
    track.setAttribute("data-named", String(named));
    nodes.forEach((node, index) => {
      node.style.setProperty("--x", graph.x(index) + "px");
      node.style.setProperty("--top", graph.base - size + "px");
      node.style.setProperty("--size", size + "px");
      // The first and the last have less room, up to the edge, or the row would scroll without a need.
      node.style.setProperty("--gap", Math.floor(2 * Math.min(gap / 2, graph.x(index), width - graph.x(index))) + "px");
    });
    // Swap only the drawing, so a focused figure keeps focus while the stage resizes.
    if (old?.parentNode === track) old.replaceWith(graph.svg);
    else track.replaceChildren(graph.svg, ...nodes);
    cite(cited);
    graph.show(step);
  }

  // The bubble stands over the current speaker but never leaves the stage; its tail still points at the speaker.
  function place() {
    if (!graph || bubble.hidden) return;
    const tip = graph.x(Math.max(0, step)) - rail.scrollLeft;
    const size = bubble.offsetWidth;
    const shift = Math.max(0, Math.min(rail.clientWidth - size, tip - size / 2));
    bubble.style.setProperty("--shift", shift + "px");
    bubble.style.setProperty("--tip", Math.max(24, Math.min(size - 24, tip - shift)) + "px");
  }

  const resize = new ResizeObserver(() => {
    layout();
    place();
  });
  resize.observe(rail);
  rail.addEventListener("scroll", place, { passive: true });

  // `current` is the step to draw first: a what-if can make the case shorter than the step shown before it.
  function setModel(next, current = 0) {
    model = next;
    step = current;
    shown = null;
    nodes = model.caseData.exhibits.map((exhibit, index) => {
      const marker = model.markers.get(exhibit.id);
      const details = [
        marker.checkpoint && copy("checkpoint"),
        marker.firstErrors.length > 0 && copy("firstErrors", { judges: marker.firstErrors.map(id => t(judgeInfo[id].name, locale)).join(" / ") }),
        marker.branch && copy("branchTip"),
      ].filter(Boolean);
      const name = localized(model.actors.get(exhibit.actorId).name);
      const text = name + ": " + localized(exhibit.text);
      return button(h("span", { class: "stage__name", "aria-hidden": "true" }, name), () => onStep(index), {
        class: "stage__node",
        title: text,
        "aria-label": copy("timelineMark", {
          number: exhibitNumber(model, exhibit.id), text, markers: details.length ? " · " + details.join(" · ") : "",
        }),
      });
    });
    graph = undefined;
    layout();
  }

  const how = label => [icon(KNOWS[label]), copy("exhibit." + label)];
  // When a what-if changed how the speaker knows, the timeline's own answer is struck out before the new one; the
  // quote stays as it was said.
  function knows(label, changed, was) {
    if (!changed || !was || was === label) {
      return [h("span", { class: "say__how" }, how(label)), changed && h("span", { class: "say__if" }, copy("whatIfTag"))];
    }
    return [
      h("span", { class: "sr-only" }, copy("basisWas", { before: copy("exhibit." + was), after: copy("exhibit." + label) })),
      h("s", { class: "say__how", "aria-hidden": "true" }, how(was)),
      h("span", { class: "say__how say__if", title: copy("whatIfTag"), "aria-hidden": "true" }, how(label)),
    ];
  }

  function fill(row, changed, before) {
    const { exhibit, actor, label } = row;
    bubble.replaceChildren(
      h("div", { class: "say__head" },
        h("strong", { class: "say__name" }, localized(actor.name)),
        knows(label, changed, before && exhibitLabel(before, actor)),
        whatIfMenu(model, exhibit, copy, locale, onEdit, onMenuOpen)),
      h("p", { class: "say__quote" }, localized(exhibit.text)));
    // The bubble pops up again for each speaker.
    bubble.classList.toggle("say--again");
  }

  function setPlaying(playing) {
    play.replaceChildren(icon(playing ? "pause" : "play"));
    play.setAttribute("aria-label", copy(playing ? "pause" : "play"));
    play.title = play.getAttribute("aria-label");
  }

  function update(view, current, playing, changed, baseline = () => undefined) {
    step = current;
    graph?.show(step);
    // Only the current figure is a tab stop; the arrow keys move along the row, and focus follows them.
    const focused = nodes.includes(document.activeElement);
    nodes.forEach((node, index) => {
      node.tabIndex = index === step ? 0 : -1;
      node.classList.toggle("is-future", index > step);
      if (index === step) node.setAttribute("aria-current", "step");
      else node.removeAttribute("aria-current");
    });
    if (focused) nodes[step]?.focus({ preventScroll: true });
    const location = { current: step + 1, total: nodes.length };
    position.textContent = copy("timelineCompact", location);
    position.setAttribute("aria-label", copy("timelineNumber", location));
    previous.disabled = step < 1;
    next.disabled = step >= nodes.length - 1;
    play.disabled = nodes.length < 2;
    setPlaying(playing);

    const row = view.rows[step];
    bubble.hidden = !row;
    empty.hidden = nodes.length > 0;
    const isChanged = Boolean(row && changed.has(row.exhibit.id));
    if (row && (shown?.exhibit !== row.exhibit || shown.changed !== isChanged)) {
      shown = { exhibit: row.exhibit, changed: isChanged };
      fill(row, isChanged, baseline(row.exhibit.id));
    }
    const notes = model.caseData.truth?.notes;
    note.hidden = !notes || !row || step !== nodes.length - 1;
    note.replaceChildren(...(note.hidden ? [] : [icon("book"), h("span", { class: "sr-only" }, copy("notes")), localized(notes)]));
    place();
  }

  function reveal() {
    if (!graph) return;
    const center = graph.x(Math.max(0, step));
    if (center - 48 < rail.scrollLeft) rail.scrollLeft = center - 48;
    else if (center + 48 > rail.scrollLeft + rail.clientWidth) rail.scrollLeft = center + 48 - rail.clientWidth;
  }

  // Picks out the exhibits a verdict cites; an empty list shows everybody again.
  function cite(ids) {
    cited = ids;
    graph?.cite(ids.map(id => model.positions.get(id)).filter(index => index !== undefined));
  }

  return {
    element, setModel, update, setPlaying, reveal, cite,
    focusCurrent: () => nodes[step]?.focus({ preventScroll: true }),
    dispose: () => resize.disconnect(),
  };
}
