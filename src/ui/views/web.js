import { connection, mostAsked, webIndex } from "../../agent/web-map.js";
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

// An arc from one site to the next, its arrow at the site that is asked.
function hop(direction) {
  const svg = shape("svg", { viewBox: "0 0 72 34", focusable: "false" });
  svg.append(shape("path", { d: "M6 30Q36 -2 66 30" }), shape("path", { d: "M56.5 27.5L66 30L64 20.5" }));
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

function sentence(web, result, copy) {
  const name = id => web.nodes.get(id).name;
  if (result.kind === "same") return copy("webSame");
  if (result.kind === "asks") {
    const [asker, ...rest] = result.path;
    const source = rest.at(-1);
    const between = rest.slice(0, -1);
    return between.length === 0
      ? copy("webAsks", { asker: name(asker), source: name(source) })
      : copy("webAsksThrough", { asker: name(asker), source: name(source), between: between.map(name).join(", ") });
  }
  if (result.kind === "shared") {
    const direct = result.left.length === 2 && result.right.length === 2;
    return copy(direct ? "webShared" : "webSharedThrough", { source: name(result.via) });
  }
  return [copy("webNone"), ...result.unread.map(id => copy("webUnread", { site: name(id) }))].join(" ");
}

export function webView(map, route, copy, locale) {
  const web = webIndex(map);
  const sites = [...web.nodes.values()].filter(node => node.listed)
    .sort((x, y) => x.name.localeCompare(y.name, locale, { sensitivity: "base" }));
  const known = id => web.nodes.get(id)?.listed;
  let a = known(route.a) ? route.a : known(FIRST) ? FIRST : sites[0]?.id;
  let b = known(route.b) ? route.b : known(SECOND) ? SECOND : sites[1]?.id ?? a;

  const picker = (id, label, value, onPick) => h("div", { class: "web-pick" },
    h("label", { for: id, class: "sr-only" }, label),
    h("select", { id, on: { change: event => onPick(event.currentTarget.value) } },
      sites.map(site => h("option", { value: site.id, selected: site.id === value }, site.name))));

  const figure = h("figure", { class: "web-link" });
  function draw() {
    const result = connection(web, a, b);
    const { row, arcs, source } = chain(result, a, b);
    const linked = result.kind === "asks" || result.kind === "shared";
    const items = [];
    row.forEach((id, index) => {
      const node = web.nodes.get(id);
      const kind = id === source ? "source" : id === a || id === b ? "picked" : "between";
      items.push(h("li", { class: "web-node web-node--" + kind }, mark(node), siteName(node)));
      if (index < arcs.length) items.push(hop(arcs[index]));
      else if (index < row.length - 1) items.push(h("li", { class: "web-gap", "aria-hidden": "true" }));
    });
    figure.replaceChildren(
      h("ol", { class: "web-chain" + (linked ? " is-linked" : "") }, items),
      h("figcaption", { class: "web-verdict" },
        h("strong", { class: "decision web-stamp " + (linked ? "decision--hold" : "decision--go") },
          copy(linked ? "webLinked" : result.kind === "same" ? "webSameStamp" : "webNoLink"),
          h("span", { class: "web-stamp__date" }, web.read)),
        h("p", { class: "web-sentence", "aria-live": "polite" }, sentence(web, result, copy))));
  }
  function pick(first, second) {
    a = first;
    b = second;
    history.replaceState(null, "", webHref(a, b));
    draw();
  }
  draw();

  const hubs = mostAsked(web, 6).map(({ id, askers }) => {
    const node = web.nodes.get(id);
    const callers = web.askedBy.get(id).map(caller => web.nodes.get(caller));
    return h("li", {},
      h("a", { class: "web-hub", href: webHref(callers[0].id, id), "aria-label": copy("webHubLabel", { site: node.name, count: askers }) },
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
      h("p", {}, h("a", { href: map.directory, target: "_blank", rel: "noopener" },
        copy("webHelpSource", { count: sites.length, date: web.read })))));

  return {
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
