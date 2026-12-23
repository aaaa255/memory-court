import { figure } from "../components/figures.js";
import { icon } from "../components/icons.js";
import { sourceCounter } from "../components/source-counter.js";
import { h, shape } from "../dom.js";
import { textParts } from "../i18n.js";

/* The counter's page: list who told you something and how they know, and see how many sources there are. Three small
   sums under it show the rule it counts by. */

function link(css) {
  const svg = shape("svg", { viewBox: "0 0 60 24", class: "sum__link " + css, "aria-hidden": "true", focusable: "false" });
  svg.append(shape("path", { d: css === "is-unknown" ? "M3 12H57" : "M3 12H55M48.5 5.5L55.5 12L48.5 18.5" }));
  return svg;
}

const SUMS = [
  { id: "saw", sign: "eye", sum: "+1", scene: () => [figure("person", { look: 0, role: "source" })] },
  { id: "heard", sign: "ear", sum: "+0", scene: () => [figure("person", { look: 1 }), link("is-known"), figure("person", { look: 0, role: "source" })] },
  { id: "unsaid", sign: "ask", sum: "+?", scene: () => [figure("person", { look: 2 }), link("is-unknown"), figure("ghost", { role: "unknown" })] },
];

export function countView(copy, store, paste) {
  const counter = sourceCounter(copy, store, paste);
  const element = h("div", { class: "page-width count-page" },
    h("h1", { class: "headline" }, textParts(copy, "countTitle", { accent: h("span", { class: "headline__accent" }, copy("countTitleAccent")) })),
    counter.element, counter.tools,
    h("section", { class: "sums", "aria-label": copy("sums") },
      h("ul", { class: "sums__list" }, SUMS.map(({ id, sign, sum, scene }) => h("li", { class: "sum" },
        h("div", { class: "sum__scene", "aria-hidden": "true" }, scene()),
        h("p", { class: "sum__foot" }, h("span", { class: "sum__how" }, icon(sign), copy("sum." + id)), h("strong", {}, sum))))),
      h("ul", { class: "limits" }, [["scales", "limitTruth"], ["lock", "limitPrivate"]].map(([sign, key]) => h("li", {}, icon(sign), copy(key))))));
  return { element, counter };
}
