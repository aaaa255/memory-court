import { shape } from "../dom.js";
import { buildReplay, evidenceLinks, isSource, stepView } from "../model.js";
import { figure } from "./figures.js";

/* A case drawn as the people, robots and records that speak in it, left to right in the order the court heard them. The
   red ones are sources. An arc under the row leads from a report back to the one it repeats, and is red as long as it
   ends at a source. A black arc leads from a retraction to what it takes back, which is struck out, and the arcs that
   led there turn grey. show(step) draws the case as it stood after that exhibit; later ones stay faint. */

/** How each author of a case is drawn, wherever they speak: one who keeps records as a page, another system as a robot. */
export function castOf({ actors, exhibits }) {
  const looks = { person: 0, ai: 0, record: 0 };
  const keepers = new Set(exhibits.filter(exhibit => exhibit.type === "record").map(exhibit => exhibit.actorId));
  return new Map(actors.map(({ id, kind }) => {
    const look = kind === "person" ? "person" : keepers.has(id) ? "record" : "ai";
    return [id, { kind: look, look: looks[look]++ }];
  }));
}

/** The author of one exhibit, in red as long as it is a source. `row` comes from stepView(). */
export function authorFigure(cast, row) {
  const { kind, look } = cast.get(row.exhibit.actorId);
  return figure(kind, { look, role: isSource(row) ? "source" : "heard" });
}

// Length of the quadratic curve from a to b through control point c, so dashes keep one size on every arc.
function curveLength(a, c, b) {
  let length = 0;
  let previous = a;
  for (let i = 1; i <= 24; i++) {
    const k = i / 24;
    const point = [0, 1].map(axis => (1 - k) ** 2 * a[axis] + 2 * (1 - k) * k * c[axis] + k * k * b[axis]);
    length += Math.hypot(point[0] - previous[0], point[1] - previous[1]);
    previous = point;
  }
  return length;
}

// A small badge at a figure's shoulder: a question mark for a report without a source, a cross for a retraction.
function badge(kind, x, y, r) {
  const node = shape("g", { class: "graph-badge" });
  node.append(shape("circle", { cx: x, cy: y, r }));
  if (kind === "retraction") node.append(shape("path", { d: `M${x - r * .36} ${y - r * .36}l${r * .72} ${r * .72}m0 ${-r * .72}l${-r * .72} ${r * .72}` }));
  else {
    const mark = shape("text", { x, y, "font-size": (r * 1.5).toFixed(1) });
    mark.textContent = "?";
    node.append(mark);
  }
  return node;
}

/**
 * Options: `model` reuses a replay you already built, `end` is the last step drawn (default: every exhibit), and `trim`
 * leaves out what comes after it. `width` is the drawing's, `size` a figure's width and `reach` the widest step between
 * two figures. `foot` leaves room for names under the figures, `sag` says how deep the arcs may hang, and `className` is
 * added to the svg. Returns the svg, the step views it was drawn from, the last step, the `peak`, x(index) for the middle
 * of each figure, show(step), where step -1 shows nothing heard yet, and cite(indexes), which picks out some figures and
 * fades the rest.
 */
export function evidenceGraph(caseData, options = {}) {
  const { model = buildReplay(caseData), width = 420, size = 34, reach = 150, foot = 0, sag = 26, className = "", trim = false } = options;
  const count = caseData.exhibits.length;
  const end = Math.min(options.end ?? count - 1, count - 1);
  const views = Array.from({ length: end + 1 }, (_, step) => stepView(model, step));
  const slots = trim ? end + 1 : count;
  const top = size * .16;
  const base = top + size;
  const height = base + foot + sag + 9;
  const step = Math.min(reach, (width - size * 1.3) / Math.max(1, slots - 1));
  const x = index => width / 2 + (index - (slots - 1) / 2) * step;
  const svg = shape("svg", { viewBox: `0 0 ${width} ${height}`, class: ("graph " + className).trim(), "aria-hidden": "true", focusable: "false" });
  if (end < 0) return { svg, views, end, peak: end, x, base, height, show() {}, cite() {} };

  const spotlight = shape("circle", { r: size * .64, cx: 0, cy: base - size * .54, class: "graph-now" });
  svg.append(spotlight);
  // A later record from the same source can take over a report's arc, so each step has its own arcs. Each distinct
  // arc is drawn once and remembers the steps where it holds.
  const arcs = new Map();
  views.forEach((view, index) => {
    for (const { from, to, retraction } of evidenceLinks(model, index, view)) {
      const key = from + ">" + to;
      if (!arcs.has(key)) {
        const y = base + foot + 5;
        const lift = sag * (.34 + .66 * Math.abs(from - to) / Math.max(1, slots - 1));
        const [a, c, b] = [[x(from), y], [(x(from) + x(to)) / 2, y + lift * 2], [x(to), y]];
        const path = shape("path", {
          d: "M" + a.map(Math.round).join(" ") + " Q" + c.map(Math.round).join(" ") + " " + b.map(Math.round).join(" "),
          class: "graph-arc" + (retraction ? " graph-arc--retraction" : ""),
        });
        path.style.setProperty("--length", curveLength(a, c, b).toFixed(1));
        svg.append(path);
        arcs.set(key, { path, to, retraction, steps: new Set() });
      }
      arcs.get(key).steps.add(index);
    }
  });

  const cast = castOf(caseData);
  const nodes = views[end].rows.slice(0, slots).map(row => {
    const { index, label } = row;
    const { kind, look } = cast.get(row.exhibit.actorId);
    const body = figure(kind, { look });
    for (const [name, value] of Object.entries({ x: x(index) - size / 2, y: base - size, width: size, height: size })) body.setAttribute(name, value.toFixed(1));
    const strike = shape("line", { x1: x(index) - size * .52, y1: base - size * .04, x2: x(index) + size * .52, y2: base - size * .98, class: "graph-strike" });
    const node = shape("g", {});
    node.append(body, ...(label === "retraction" || label === "unstated" ? [badge(label, x(index) + size * .38, base - size * .1, size * .19)] : []), strike);
    svg.append(node);
    return { node, body, note: label === "note" };
  });

  let cited = new Set();
  const show = step => {
    const view = views[Math.max(0, step)];
    const sources = view.rows.map(row => row.index <= step && isSource(row));
    const root = index => model.positions.get(view.rows[index].fact.rootId) ?? index;
    nodes.forEach(({ node, body, note }, index) => {
      const state = index > step ? "future" : view.rows[index].fact.state;
      node.setAttribute("class", "graph-node" + (index === step ? " is-now" : "") + (note ? " is-note" : "")
        + (state === "future" ? " is-future" : state === "retracted" ? " is-retracted" : state === "active" ? "" : " is-inactive")
        + (cited.has(index) ? " is-cited" : ""));
      body.classList.toggle("fig--source", sources[index]);
      body.classList.toggle("fig--heard", !sources[index]);
    });
    for (const { path, to, retraction, steps } of arcs.values()) {
      const shown = steps.has(step);
      path.classList.toggle("is-shown", shown);
      path.classList.toggle("is-broken", shown && !retraction && !sources[root(to)]);
    }
    spotlight.style.transform = "translateX(" + x(Math.max(0, step)) + "px)";
  };
  const cite = indexes => {
    cited = new Set(indexes);
    svg.classList.toggle("is-citing", cited.size > 0);
    nodes.forEach(({ node }, index) => node.classList.toggle("is-cited", cited.has(index)));
  };
  // The step where the most reports lead to a source that stands: the rumor at its largest.
  const peak = views.reduce((best, view, step) => {
    const standing = evidenceLinks(model, step, view).filter(({ to, retraction }) => !retraction && isSource(view.rows[model.positions.get(view.rows[to].fact.rootId) ?? to])).length;
    return standing > best.standing ? { step, standing } : best;
  }, { step: end, standing: 0 }).step;
  return { svg, views, end, peak, x, base, height, show, cite };
}
