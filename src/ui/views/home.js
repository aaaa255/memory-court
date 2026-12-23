import { startEcho } from "../components/echo.js";
import { figure } from "../components/figures.js";
import { hearBox } from "../components/hear-box.js";
import { icon } from "../components/icons.js";
import { h, shape } from "../dom.js";
import { textParts } from "../i18n.js";

/* The home page: put in what you heard, and under it everything else the site can do, each with a picture and a few
   words. Rings travel out from the source behind the box. */

const one = (kind, look, role) => h("span", { class: "feature__one" }, figure(kind, { look, role }));
const mark = (sign, css) => h("span", { class: "feature__mark feature__mark--" + css }, icon(sign));

function link() {
  const svg = shape("svg", { viewBox: "0 0 30 24", class: "feature__link", focusable: "false" });
  svg.append(shape("path", { d: "M3 12H26M19.5 5.5L26 12L19.5 18.5" }));
  return svg;
}

const FEATURES = [
  { id: "count", name: "countNav", href: "#/count", picture: () => [one("person", 3), one("ai", 0), mark("plus", "add")] },
  { id: "web", name: "webNav", href: "#/web", picture: () => [one("ai", 1), link(), one("ai", 0, "source")] },
  { id: "docket", name: "docketNav", href: "#/docket", picture: () => [one("record", 0, "source"), one("person", 2), mark("play", "play")] },
  { id: "judges", name: "judgesNav", href: "#/judges", picture: () => [one("judge", "headcount"), one("judge", "provenance")] },
  { id: "clerk", name: "clerkTitle", picture: () => [one("clerk"), mark("more", "says")] },
  { id: "agents", name: "agentNav", href: "#/agents", picture: () => [one("ai", 2), mark("plug", "plug"), one("clerk")] },
];

export function homeView(copy, store, { count, openClerk }) {
  const motion = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const canvas = h("canvas", { class: "home__rings", "aria-hidden": "true" });
  let echo = null;
  const box = hearBox(copy, store, { motion, count, ask: openClerk, found: () => echo?.ring() });
  const element = h("div", { class: "page-width home" }, canvas,
    h("h1", { class: "headline" }, textParts(copy, "heroTitle", { accent: h("span", { class: "headline__accent" }, copy("heroAccent")) })),
    box.element,
    h("ul", { class: "features", "aria-label": copy("features") }, FEATURES.map(({ id, name, href, picture }) => {
      const parts = [
        h("span", { class: "feature__picture", "aria-hidden": "true" }, picture()),
        h("span", { class: "feature__text" }, h("strong", {}, copy(name)), " ", h("span", {}, copy("do." + id))),
      ];
      return h("li", {}, href ? h("a", { class: "feature", href }, parts) : h("button", { type: "button", class: "feature", on: { click: () => openClerk() } }, parts));
    })));
  echo = startEcho(canvas, () => {
    const [seat, page] = [box.source(), canvas.getBoundingClientRect()];
    return { x: seat.left - page.left + seat.width / 2, y: seat.top - page.top + seat.height / 2, wide: page.width < 620 ? 1 : 1.5 };
  });
  return {
    element, box,
    dispose() {
      box.stop();
      echo.stop();
    },
  };
}
