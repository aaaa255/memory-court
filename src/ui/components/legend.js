import { h } from "../dom.js";
import { figure } from "./figures.js";
import { icon } from "./icons.js";

/* The replay's legend, folded behind a "?" button: the marks of the row and of the bench, drawn as they appear there. */

const mark = (name, ...parts) => h("span", { class: "legend__mark" + (name ? " legend__mark--" + name : ""), "aria-hidden": "true" }, parts);
const line = name => h("span", { class: "legend__line legend__line--" + name, "aria-hidden": "true" });
const ENTRIES = [
  ["source", () => mark("", figure("record", { role: "source" }), figure("person", { role: "source" }))],
  ["heard", () => mark("", figure("person", { look: 1 }), figure("ai"))],
  ["trace", () => mark("", line("source"))],
  ["withdrawn", () => mark("struck", figure("record"))],
  ["sourceGone", () => mark("", line("gone"))],
  ["marks", () => mark("", h("span", { class: "tick" }, icon("done")), h("span", { class: "tick tick--wrong" }, icon("close")))],
];

export function legend(copy) {
  return h("details", { class: "legend" },
    h("summary", { "aria-label": copy("legend"), title: copy("legend") }, icon("ask")),
    h("div", { class: "legend__panel" },
      h("ul", { class: "legend__list" }, ENTRIES.map(([key, draw]) => h("li", {}, draw(), h("span", {}, copy("legend." + key))))),
      h("p", { class: "legend__stamps" }, ["established", "unverified", "contested", "withdrawn"].map(status =>
        h("span", { class: "stamp stamp--" + status }, copy("status." + status))))));
}
