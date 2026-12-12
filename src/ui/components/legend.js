import { h } from "../dom.js";
import { shape } from "./evidence-graph.js";

/* The replay's legend, folded behind a "?" button. Every mark of the evidence graph and the bench is drawn here the
   same way it appears on the page, with a word or two next to it. */

const R = 6.5;

function sample(...children) {
  const svg = shape("svg", { viewBox: "0 0 32 20", class: "legend__sample", "aria-hidden": "true", focusable: "false" });
  svg.append(...children);
  return svg;
}

function dot(kind = "", { x = 16, r = R, square = false } = {}) {
  const node = shape("g", { class: ("graph-node " + kind).trim() });
  node.append(square
    ? shape("rect", { x: x - r, y: 10 - r, width: 2 * r, height: 2 * r, rx: r * 0.42 })
    : shape("circle", { cx: x, cy: 10, r }));
  return node;
}

const mark = (name, symbol) => h("span", { class: "legend__mark", "aria-hidden": "true" },
  h("span", { class: "stage__mark--" + name }, symbol));

const ENTRIES = [
  ["report", () => sample(dot())],
  ["heard", () => sample(dot("graph-node--heard"))],
  ["system", () => sample(dot("", { square: true }))],
  ["source", () => sample(shape("path", { d: "M25 13Q16 -1 7 13", class: "legend__arc" }),
    dot("", { x: 7, r: 4.2 }), dot("graph-node--heard", { x: 25, r: 4.2 }))],
  ["retraction", () => sample(dot("graph-node--retraction"))],
  ["withdrawn", () => sample(dot("is-retracted"),
    shape("line", { x1: 8.5, y1: 17.5, x2: 23.5, y2: 2.5, class: "graph-strike is-shown" }))],
  ["sourceGone", () => sample(dot("is-inactive"))],
  ["now", () => sample(dot(), shape("circle", { cx: 16, cy: 10, r: R + 3, class: "graph-ring" }))],
  ["checkpoint", () => mark("checkpoint", "◆")],
  ["firstError", () => mark("error", "✕")],
  ["branch", () => mark("branch", "⑂")],
];

export function legend(copy) {
  const mini = (kind, letter) => h("span", { class: "mini " + kind }, letter);
  return h("details", { class: "legend" },
    h("summary", { "aria-label": copy("legend"), title: copy("legend") }, "?"),
    h("div", { class: "legend__panel" },
      h("ul", { class: "legend__list" }, ENTRIES.map(([key, draw]) =>
        h("li", {}, draw(), h("span", {}, copy("legend." + key))))),
      h("ul", { class: "legend__list legend__list--bench" },
        h("li", {}, h("span", { class: "legend__chain", "aria-hidden": "true" },
          mini("mini--heard", "R"), "→", mini("", "C")), h("span", {}, copy("legend.traces"))),
        h("li", {}, h("span", { class: "legend__chain", "aria-hidden": "true" },
          h("span", { class: "mark" }, "✓"), h("span", { class: "mark mark--wrong" }, "✗")),
        h("span", {}, copy("legend.marks")))),
      h("p", { class: "legend__stamps" }, ["established", "unverified", "contested", "withdrawn"].map(status =>
        h("span", { class: "stamp stamp--" + status }, copy("status." + status))))));
}
