import { figure } from "../components/figures.js";
import { icon } from "../components/icons.js";
import { h, shape } from "../dom.js";

// Somebody who tells of a page, and the source that is not there.
function missingSource() {
  const line = shape("svg", { viewBox: "0 0 64 12", class: "sum__link is-unknown", "aria-hidden": "true", focusable: "false" });
  line.append(shape("path", { d: "M3 6H61" }));
  return h("div", { class: "lost", "aria-hidden": "true" }, figure("person"), line, figure("ai"), line.cloneNode(true), figure("ghost", { role: "unknown" }));
}

export function notFoundView(copy) {
  return { element: h("div", { class: "page-width not-found" },
    h("h1", { class: "headline" }, copy("notFoundTitle")),
    missingSource(),
    h("div", { class: "tools" }, h("a", { class: "tool tool--main", href: "#/" }, icon("arrow-back"), h("span", {}, copy("backHome"))))) };
}
