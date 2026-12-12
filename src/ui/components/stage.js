import { judgeInfo, t } from "../../engine/index.js";
import { button, h } from "../dom.js";
import { exhibitLabel, exhibitNumber } from "../model.js";
import { evidenceGraph } from "./evidence-graph.js";
import { whatIfMenu } from "./whatif-menu.js";

/* The replay's stage. The case's evidence graph shows every exhibit as its author's initial; each dot is also a
   button that steps the replay there, and hovering one shows what was said. A speech bubble under the current dot
   holds the current exhibit and its what-if menu. Marks under a dot flag a checkpoint ◆, a judge's first
   misjudgment ✕ and the step where an alternate timeline first differs ⑂. Dots stay at least GAP pixels apart, so
   on a narrow screen the graph scrolls sideways. */

const GAP = 30;
const marks = [["checkpoint", "◆"], ["error", "✕"], ["branch", "⑂"]];

export function initialOf(name) {
  return Array.from(name)[0]?.toUpperCase() ?? "";
}

export function stage({ copy, locale, localized, onStep, onPrevious, onNext, onPlay, onEdit, onMenuOpen }) {
  const track = h("div", { class: "stage__track" });
  const rail = h("div", { class: "stage__rail" }, track);
  const bubble = h("div", { class: "bubble" });
  const note = h("aside", { class: "stage__note", hidden: true });
  const empty = h("p", { class: "empty-state", hidden: true }, copy("noExhibits"));
  const position = h("span", { class: "stage__position numeric" });
  function transport(key, symbol, handler, style = "outline") {
    return button(symbol, handler, {
      class: "button button--" + style + " button--small", "aria-label": copy(key), title: copy(key),
    });
  }
  const previous = transport("previous", "‹", onPrevious);
  const play = transport("play", "▶", onPlay, "primary");
  const next = transport("next", "›", onNext);
  const element = h("section", { class: "stage", "aria-label": copy("timelineLabel") },
    h("div", { class: "stage__controls" }, previous, play, next, position), rail, empty, bubble, note);

  let model;
  let graph;
  let width = 0;
  let step = 0;
  let nodes = [];
  let flags = [];
  let shown = null;
  let cited = [];

  function layout() {
    if (!model) return;
    const count = model.caseData.exhibits.length;
    const wanted = Math.max(Math.floor(rail.clientWidth), 40 + Math.max(0, count - 1) * GAP);
    if (graph && wanted === width) return;
    width = wanted;
    const radius = Math.round(Math.max(11, Math.min(17, (width - 40) / Math.max(1, count - 1) * 0.3)));
    const base = radius + 50;
    const height = base + radius + 16;
    const previous = graph?.svg;
    graph = evidenceGraph(model.caseData, {
      model, width, height, base, radius, arc: 46, dip: radius + 9, className: "stage__graph",
      initial: row => initialOf(localized(row.actor.name)),
    });
    track.style.width = width + "px";
    track.style.setProperty("--marks", height + "px");
    nodes.forEach((node, index) => {
      node.style.setProperty("--x", graph.x(index) + "px");
      node.style.setProperty("--y", base + "px");
      node.style.setProperty("--size", radius * 2 + 10 + "px");
    });
    flags.forEach((flag, index) => flag.style.setProperty("--x", graph.x(index) + "px"));
    // Swap only the drawing, so a focused dot keeps focus while the stage resizes.
    if (previous?.parentNode === track) previous.replaceWith(graph.svg);
    else track.replaceChildren(graph.svg, ...nodes, ...flags);
    cite(cited);
    graph.show(step);
  }

  // The bubble sits under the current dot but never leaves the stage; its pointer still aims at the dot.
  function place() {
    if (!graph || bubble.hidden) return;
    const tip = graph.x(Math.max(0, step)) - rail.scrollLeft;
    const size = bubble.offsetWidth;
    const shift = Math.max(0, Math.min(rail.clientWidth - size, tip - size / 2));
    bubble.style.setProperty("--shift", shift + "px");
    bubble.style.setProperty("--tip", Math.max(18, Math.min(size - 18, tip - shift)) + "px");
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
    nodes = [];
    flags = [];
    model.caseData.exhibits.forEach((exhibit, index) => {
      const marker = model.markers.get(exhibit.id);
      const on = [marker.checkpoint, marker.firstErrors.length > 0, marker.branch];
      const details = [];
      if (on[0]) details.push(copy("checkpoint"));
      if (on[1]) details.push(copy("firstErrors", {
        judges: marker.firstErrors.map(id => t(judgeInfo[id].name, locale)).join(" / "),
      }));
      if (on[2]) details.push(copy("branchTip"));
      const text = localized(model.actors.get(exhibit.actorId).name) + ": " + localized(exhibit.text);
      nodes.push(button("", () => onStep(index), {
        class: "stage__node",
        title: text,
        "aria-label": copy("timelineMark", {
          number: exhibitNumber(model, exhibit.id), text, markers: details.length ? " · " + details.join(" · ") : "",
        }),
      }));
      flags.push(h("span", { class: "stage__marks", "aria-hidden": "true" },
        marks.map(([name, symbol], kind) => on[kind] && h("span", { class: "stage__mark--" + name }, symbol))));
    });
    graph = undefined;
    layout();
  }

  // When a what-if changed how the author knows, the timeline's own tag is struck out and points to the
  // hypothetical one; the quote stays as the author said it.
  function tags(label, changed, was) {
    if (!changed || !was || was === label) {
      return [h("span", { class: "type-tag type-tag--" + label }, copy("exhibit." + label)),
        changed && h("span", { class: "chip chip--what-if" }, copy("whatIfTag"))];
    }
    const before = copy("exhibit." + was);
    const after = copy("exhibit." + label);
    return h("span", { class: "basis-change" },
      h("span", { class: "sr-only" }, copy("basisWas", { before, after })),
      h("s", { class: "type-tag type-tag--" + was, "aria-hidden": "true" }, before),
      h("span", { class: "basis-change__arrow", "aria-hidden": "true" }, "→"),
      h("span", { class: "type-tag type-tag--what-if", title: copy("whatIfTag"), "aria-hidden": "true" }, after));
  }

  function fill(row, changed, before) {
    const { exhibit, actor, label } = row;
    const name = localized(actor.name);
    bubble.classList.toggle("bubble--retraction", exhibit.type === "retraction");
    bubble.replaceChildren(h("div", { class: "bubble__body" },
      h("div", { class: "bubble__head" },
        h("span", { class: "avatar avatar--" + actor.kind + " avatar--" + label, "aria-hidden": "true" }, initialOf(name)),
        h("strong", { class: "bubble__name" }, name),
        tags(label, changed, before && exhibitLabel(before, actor)),
        whatIfMenu(model, exhibit, copy, locale, onEdit, onMenuOpen)),
      h("p", { class: "bubble__quote" }, localized(exhibit.text))));
  }

  function setPlaying(playing) {
    play.textContent = playing ? "Ⅱ" : "▶";
    play.setAttribute("aria-label", copy(playing ? "pause" : "play"));
    play.title = play.getAttribute("aria-label");
  }

  function update(view, current, playing, changed, baseline = () => undefined) {
    step = current;
    graph?.show(step);
    // Only the current dot is a tab stop; the arrow keys move between dots, and focus follows them.
    const focused = nodes.includes(document.activeElement);
    nodes.forEach((node, index) => {
      node.tabIndex = index === step ? 0 : -1;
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
    note.replaceChildren(...(note.hidden ? [] : [h("strong", {}, copy("notes")), " ", localized(notes)]));
    place();
  }

  function reveal() {
    if (!graph) return;
    const center = graph.x(Math.max(0, step));
    if (center - 48 < rail.scrollLeft) rail.scrollLeft = center - 48;
    else if (center + 48 > rail.scrollLeft + rail.clientWidth) rail.scrollLeft = center + 48 - rail.clientWidth;
  }

  // Picks out the exhibits a verdict cites; an empty list shows every dot again.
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
