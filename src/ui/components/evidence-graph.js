import { buildReplay, evidenceLinks, stepView } from "../model.js";

/* A case drawn as one dot per exhibit, left to right in the order the court heard them. A dot is hollow when its
   author only heard the claim from someone else. An arc above the line joins a report to the source it repeats; a
   red arc below joins a retraction to what it withdraws. show(step) draws the case as it stood after that exhibit:
   later dots stay faint, withdrawn ones are struck out, and arcs into them turn red and dashed. The cover card and
   the docket draw small dots; the replay writes each author's initial in a larger dot, square for a system. */

const NS = "http://www.w3.org/2000/svg";
const BROKEN = new Set(["retracted", "source-inactive", "superseded"]);
const TRACE_MS = 650;
const TRACE_DASH = 16;

/** SVG elements need their namespace, so they cannot come from h(). */
export function shape(tag, attributes = {}) {
  const element = document.createElementNS(NS, tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, String(value));
  return element;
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

/**
 * Options: `model` reuses a replay you already built, `end` is the last step drawn (default: every exhibit),
 * `width`, `height` and `base` size the viewBox and place the line of dots, `radius` sizes the dots, `trim` leaves out the
 * dots after `end` and spreads the rest over the whole width, `initial(row)`
 * writes a letter in each dot, `arc` and `dip` cap how far arcs rise above and dip below the line, and `className`
 * is added to the svg. Returns the svg, the step views it was drawn from, the last step, x(index) for each dot,
 * show(step), where step -1 shows nothing heard yet, cite(indexes), which picks out some dots and fades the rest,
 * trace(animate), which picks out the arcs into a withdrawn source at the step shown, and clearTrace(), which stops
 * a light that is still running.
 */
export function evidenceGraph(caseData, options = {}) {
  const {
    model = buildReplay(caseData), width = 420, height = 96, base = 66, className = "",
    radius = 6.5, initial, arc = 29, dip = 13, trim = false,
  } = options;
  const count = caseData.exhibits.length;
  const end = Math.min(options.end ?? count - 1, count - 1);
  const views = Array.from({ length: end + 1 }, (_, step) => stepView(model, step));
  const pad = Math.max(18, radius + 8);
  const slots = trim ? end + 1 : count;
  const x = index => pad + index * (width - 2 * pad) / Math.max(1, slots - 1);
  const svg = shape("svg", { viewBox: "0 0 " + width + " " + height, class: ("graph " + className).trim() });
  if (end < 0) return { svg, views, end, x, show() {}, cite() {} };

  // A later record from the same source can take over a report's arc, so each step has its own arcs. Each distinct
  // arc is drawn once and remembers the steps where it holds.
  const arcs = new Map();
  views.forEach((view, step) => {
    for (const { from, to, retraction } of evidenceLinks(model, step, view)) {
      const key = from + ">" + to;
      if (!arcs.has(key)) {
        const span = Math.abs(x(from) - x(to));
        const lift = retraction ? -Math.min(dip, 6 + span * 0.04) : Math.min(arc, 9 + span * 0.2);
        const a = [x(from), base];
        const c = [(x(from) + x(to)) / 2, base - lift * 2];
        const b = [x(to), base];
        const path = shape("path", {
          d: "M" + a.join(" ") + " Q" + c.join(" ") + " " + b.join(" "),
          class: "graph-arc" + (retraction ? " graph-arc--retraction" : ""),
        });
        const length = curveLength(a, c, b);
        path.style.setProperty("--length", length.toFixed(1));
        svg.append(path);
        arcs.set(key, { path, from, to, retraction, length, steps: new Set() });
      }
      arcs.get(key).steps.add(step);
    }
  });
  const ring = shape("circle", { r: radius + 5.5, cx: 0, cy: base, class: "graph-ring" });
  svg.append(ring);
  const nodes = views[end].rows.slice(0, slots).map(row => {
    const { exhibit, index, actor } = row;
    const cx = x(index);
    const square = initial && actor?.kind === "system";
    const body = square
      ? shape("rect", { x: cx - radius, y: base - radius, width: radius * 2, height: radius * 2, rx: radius * 0.42 })
      : shape("circle", { cx, cy: base, r: radius });
    let node = body;
    if (initial) {
      const letter = shape("text", { x: cx, y: base, class: "graph-initial", "font-size": (radius * 0.82).toFixed(1) });
      letter.textContent = initial(row);
      node = shape("g", {});
      node.append(body, letter);
    }
    const reach = radius + 1.5;
    const strike = shape("line", {
      x1: cx - reach, y1: base + reach, x2: cx + reach, y2: base - reach, class: "graph-strike",
    });
    svg.append(node, strike);
    const kind = exhibit.type === "retraction" ? " graph-node--retraction"
      : exhibit.type === "note" ? " graph-node--note"
        : exhibit.basis?.type === "heard" ? " graph-node--heard" : "";
    return { node, strike, kind };
  });

  let cited = new Set();
  let lights = [];
  const clearTrace = () => {
    for (const { light, animation } of lights) {
      animation.cancel();
      light.remove();
    }
    lights = [];
  };
  const show = step => {
    clearTrace();
    const view = views[Math.max(0, step)];
    view.rows.slice(0, nodes.length).forEach((row, index) => {
      const state = index > step ? "future" : row.fact.state;
      const { node, strike, kind } = nodes[index];
      node.setAttribute("class", "graph-node" + kind + (state === "future" ? " is-future"
        : state === "retracted" ? " is-retracted" : BROKEN.has(state) ? " is-inactive" : "")
        + (cited.has(index) ? " is-cited" : ""));
      strike.classList.toggle("is-shown", state === "retracted");
    });
    for (const arc of arcs.values()) {
      const shown = arc.steps.has(step);
      arc.path.classList.toggle("is-shown", shown);
      arc.path.classList.toggle("is-broken", shown && !arc.retraction && BROKEN.has(view.rows[arc.to].fact.state));
      arc.path.classList.remove("is-traced");
    }
    ring.style.transform = "translateX(" + x(Math.max(0, step)) + "px)";
  };
  // Picks out the arcs into a withdrawn source. With `animate`, a short light also runs along each one toward the
  // source, starting from the far end of a chain, so a report that only repeats another (Max heard Rin, who cited
  // the CI run) reaches the source as one line. Returns how long the light takes, 0 when nothing runs.
  const trace = animate => {
    clearTrace();
    const broken = [...arcs.values()].filter(arc => arc.path.classList.contains("is-broken"));
    for (const arc of broken) arc.path.classList.add("is-traced");
    if (!animate || broken.length === 0) return 0;
    const leaving = new Map(broken.map(arc => [arc.from, arc]));
    const hops = arc => {
      let count = 0;
      for (let next = leaving.get(arc.to); next && count < broken.length; next = leaving.get(next.to)) count++;
      return count;
    };
    const deepest = Math.max(...broken.map(hops));
    for (const arc of broken) {
      const light = shape("path", { d: arc.path.getAttribute("d"), class: "graph-trace" });
      light.style.setProperty("stroke-dasharray", TRACE_DASH + " " + arc.length.toFixed(1));
      svg.insertBefore(light, ring);
      const animation = light.animate([{ strokeDashoffset: TRACE_DASH }, { strokeDashoffset: -arc.length }], {
        duration: TRACE_MS, delay: (deepest - hops(arc)) * TRACE_MS, easing: "ease-in", fill: "both",
      });
      animation.finished.then(() => light.remove(), () => light.remove());
      lights.push({ light, animation });
    }
    return (deepest + 1) * TRACE_MS;
  };
  const cite = indexes => {
    cited = new Set(indexes);
    svg.classList.toggle("is-citing", cited.size > 0);
    nodes.forEach(({ node }, index) => node.classList.toggle("is-cited", cited.has(index)));
  };
  return { svg, views, end, x, show, cite, trace, clearTrace };
}
