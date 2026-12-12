import { h } from "../dom.js";
import { shape } from "../components/evidence-graph.js";

const BASE = 64;

// Three reports, each repeating the one before, and the first one cites a record that is not there: a dashed slot
// with a question mark, joined by the red dashed arc the replay uses for a source that is gone.
function missingRecord() {
  const svg = shape("svg", { viewBox: "0 0 330 84", class: "missing", "aria-hidden": "true", focusable: "false" });
  const arc = (from, to, className) => shape("path", {
    d: `M${from} ${BASE}Q${(from + to) / 2} ${BASE - 56} ${to} ${BASE}`, class: className,
  });
  svg.append(arc(130, 34, "missing__arc missing__arc--gone"), arc(212, 130, "missing__arc"), arc(294, 212, "missing__arc"));
  for (const x of [130, 212, 294]) svg.append(shape("circle", { cx: x, cy: BASE, r: 7.5, class: "missing__dot" }));
  const slot = shape("g", { class: "missing__slot" });
  const mark = shape("text", { x: 34, y: BASE + 6.5, "text-anchor": "middle", class: "missing__mark" });
  mark.textContent = "?";
  slot.append(shape("circle", { cx: 34, cy: BASE, r: 17 }), mark);
  svg.append(slot);
  return svg;
}

export function notFoundView(copy) {
  return { element: h("div", { class: "page-width page-intro not-found" },
    missingRecord(),
    h("h1", {}, copy("notFoundTitle")),
    h("a", { class: "button button--primary", href: "#/docket" }, copy("backToDocket"))) };
}
