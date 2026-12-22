import { compareSites, linkText } from "../../agent/shared-source.js";
import { connection, mostAsked } from "../../agent/web-map.js";
import { shape } from "../components/evidence-graph.js";
import { h } from "../dom.js";
import { webHref } from "../router.js";

/* Same source? Two sites from the challenge's directory, and what their network files say about them: whether one
   can ask the other, or both can ask a third. The picked sites are drawn dark, the site whose answers could reach
   both in red, any site between them outlined, and an arc points from each site to the one it can ask. Below,
   the sites that the most others can ask, each a card that opens one of its links. */

const FIRST = "spare-hours";
const SECOND = "deadline-desk";

const initial = name => (name.match(/[\p{L}\p{N}]/u)?.[0] ?? "?").toUpperCase();

function mark(node, size = "") {
  return h("span", { class: ("web-mark " + size).trim(), "aria-hidden": "true" }, initial(node.name));
}

// An arc from one site to the next, its arrow at the site that is asked, or at both when each can ask the other.
function hop(direction) {
  const svg = shape("svg", { viewBox: "0 0 72 34", focusable: "false" });
  svg.append(shape("path", { d: "M6 30Q36 -2 66 30" }), shape("path", { d: "M56.5 27.5L66 30L64 20.5" }));
  if (direction === "both") svg.append(shape("path", { d: "M15.5 27.5L6 30L8 20.5" }));
  return h("li", { class: "web-hop web-hop--" + direction, "aria-hidden": "true" }, svg);
}

function siteName(node) {
  return node.listed
    ? h("a", { class: "web-node__name", href: node.page, target: "_blank", rel: "noopener" }, node.name)
    : h("span", { class: "web-node__name" }, node.name);
}

// The row of sites from `a` on the left to `b` on the right, and which way each arc between them points.
function chain(result, a, b) {
  if (result.kind === "same") return { row: [a], arcs: [], source: null };
  if (result.kind === "none") return { row: [a, b], arcs: [], source: null };
  if (result.kind === "mutual") return { row: [a, b], arcs: ["both"], source: null };
  if (result.kind === "asks") {
    const source = result.path.at(-1);
    return result.path[0] === a
      ? { row: result.path, arcs: result.path.slice(1).map(() => "right"), source }
      : { row: [...result.path].reverse(), arcs: result.path.slice(1).map(() => "left"), source };
  }
  const right = result.right.slice(0, -1).reverse();
  return {
    row: [...result.left, ...right],
    arcs: [...result.left.slice(1).map(() => "right"), ...right.map(() => "left")],
    source: result.via,
  };
}

export function webView(web, route, copy, locale) {
  const sites = [...web.nodes.values()].filter(node => node.listed)
    .sort((x, y) => x.label.localeCompare(y.label, locale, { sensitivity: "base" }));
  const known = id => web.nodes.get(id)?.listed;
  // A link that names no site opens with a pair that shows a link. One that names an unknown site leaves that pick open.
  const start = (id, usual, spare) => known(id) ? id : id ? null : known(usual) ? usual : spare?.id;
  let a = start(route.a, FIRST, sites[0]);
  let b = start(route.b, SECOND, sites[1] ?? sites[0]);

  const picker = (id, label, value, onPick) => h("div", { class: "web-pick" },
    h("label", { for: id, class: "sr-only" }, label),
    h("select", { id, on: { change: event => onPick(event.currentTarget.value) } },
      !value && h("option", { value: "", selected: true, disabled: true }, copy("webPick")),
      sites.map(site => h("option", { value: site.id, selected: site.id === value }, site.label))));

  // The sentence stays the same element, so a screen reader reads out each new one.
  const said = h("p", { class: "web-sentence", "aria-live": "polite" });
  let drawn = [];
  const verdict = h("figcaption", { class: "web-verdict" }, said);
  const figure = h("figure", { class: "web-link" }, verdict);
  function draw() {
    for (const node of drawn) node.remove();
    drawn = [];
    if (!a || !b) {
      said.textContent = copy("webUnknown");
      return;
    }
    const result = connection(web, a, b);
    const { row, arcs, source } = chain(result, a, b);
    const linked = arcs.length > 0;
    const items = [];
    row.forEach((id, index) => {
      const node = web.nodes.get(id);
      const kind = id === source ? "source" : id === a || id === b ? "picked" : "between";
      items.push(h("li", { class: "web-node web-node--" + kind }, mark(node), siteName(node)));
      if (index < arcs.length) items.push(hop(arcs[index]));
      else if (index < row.length - 1) items.push(h("li", { class: "web-gap", "aria-hidden": "true" }));
    });
    const chained = h("ol", { class: "web-chain" }, items);
    const stamp = h("strong", { class: "decision web-stamp " + (linked ? "decision--hold" : "decision--go") },
      copy(linked ? "webLinked" : result.kind === "same" ? "webSameStamp" : "webNoLink"),
      h("span", { class: "web-stamp__date" }, web.read));
    figure.prepend(chained);
    verdict.prepend(stamp);
    drawn = [chained, stamp];
    said.textContent = linkText(web, result, copy);
  }
  function pick(first, second) {
    a = first;
    b = second;
    if (a && b) history.replaceState(null, "", webHref(a, b));
    draw();
  }
  draw();

  const hubs = mostAsked(web, 6).map(({ id, askers }) => {
    const node = web.nodes.get(id);
    const callers = web.askedBy.get(id).map(caller => web.nodes.get(caller));
    return h("li", {},
      h("a", { class: "web-hub", href: webHref(callers[0].id, id), "aria-label": copy("webHubLabel", { site: node.label, count: askers }) },
        mark(node, "web-mark--source"),
        h("span", { class: "web-hub__name" }, node.name),
        h("span", { class: "web-hub__askers", "aria-hidden": "true" },
          callers.slice(0, 5).map(caller => mark(caller, "web-mark--small")),
          askers > 5 && h("span", { class: "web-hub__more" }, "+" + (askers - 5)))));
  });

  const help = h("details", { class: "legend web-help" },
    h("summary", { "aria-label": copy("webHelp") }, "?"),
    h("div", { class: "legend__panel" },
      h("p", {}, copy("webHelpText")),
      h("p", {}, h("a", { href: web.directory, target: "_blank", rel: "noopener" },
        copy("webHelpSource", { count: sites.length, date: web.read })))));

  return {
    // The comparison on screen, for the clerk: the same data it gets from check_shared_source.
    comparison: () => (a && b ? compareSites(web, a, b) : null),
    element: h("div", { class: "page-width web-page" },
      h("header", { class: "page-head" },
        h("h1", {}, copy("webTitle")),
        h("span", { class: "page-head__count", "aria-hidden": "true", title: copy("webHelpSource", { count: sites.length, date: web.read }) }, sites.length),
        help),
      h("div", { class: "web-picks" },
        picker("web-first", copy("webFirst"), a, value => pick(value, b)),
        h("span", { class: "web-picks__and", "aria-hidden": "true" }, "&"),
        picker("web-second", copy("webSecond"), b, value => pick(a, value))),
      figure,
      hubs.length > 0 && h("section", { class: "web-hubs", "aria-labelledby": "web-hubs-title" },
        h("h2", { id: "web-hubs-title" }, copy("webHubs")),
        h("ol", { class: "web-hub-list" }, hubs))),
  };
}
