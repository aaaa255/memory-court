import { compareSites, linkText } from "../../agent/shared-source.js";
import { connection, examplePairs, listedSites } from "../../agent/web-map.js";
import { relationMark } from "../components/agent-figures.js";
import { askScene } from "../components/ask-scene.js";
import { button, h } from "../dom.js";
import { textParts } from "../i18n.js";
import { webHref } from "../router.js";

/* Two AIs agree, and it may be one source. The scene plays that out with two real sites from the challenge's
   directory, by what their network files say. The three examples show the answers it can give, and the names under
   the robots pick any other two sites. Below, one small robot per listed site, red when it can ask another. */

const FIRST = "spare-hours";
const SECOND = "deadline-desk";
// The example that shows the same answer as a link's kind.
const EXAMPLE = { asks: "asks", mutual: "asks", shared: "shared", none: "none" };

export function webView(web, route, copy, locale, snapshot) {
  const motion = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const sites = listedSites(web).sort((x, y) => x.label.localeCompare(y.label, locale, { sensitivity: "base" }));
  const examples = examplePairs(web, FIRST, SECOND);
  const [first, second] = examples.asks ?? sites.map(site => site.id);
  const known = id => web.nodes.get(id)?.listed;
  // A link that names no site opens with a pair that shows a link. One that names an unknown site leaves that pick open.
  const start = (id, usual) => (known(id) ? id : id ? null : usual ?? null);
  let a = start(route.a, first);
  let b = start(route.b, second);

  function picker(id, label, onPick) {
    const none = h("option", { value: "", disabled: true }, copy("webPick"));
    const options = sites.map(site => h("option", { value: site.id }, site.label));
    const select = h("select", { id, on: { change: event => onPick(event.currentTarget.value) } }, none, options);
    return {
      element: [h("label", { for: id, class: "sr-only" }, label), select],
      // The site picked on the other side cannot be picked here too.
      show(value, other) {
        none.hidden = Boolean(value);
        for (const option of [none, ...options]) {
          const own = option.getAttribute("value");
          option.selected = own === (value ?? "");
          if (option !== none) option.disabled = own === other;
        }
      },
    };
  }
  const left = picker("web-first", copy("webFirst"), value => pick(value, b));
  const right = picker("web-second", copy("webSecond"), value => pick(a, value));
  const scene = askScene({ copy, motion, pickers: [left.element, right.element] });

  // What the scene ends on, said once for each pair. A screen reader hears this and not the steps on the way.
  const said = h("p", { class: "sr-only web-sentence", "aria-live": "polite" });
  const choices = Object.entries(examples).map(([kind, pair]) => ({
    kind,
    element: button([relationMark(kind), h("span", {}, copy("webKind." + kind))], () => pick(...pair), { class: "web-example" }),
  }));

  function draw(options) {
    const link = a && b && a !== b ? connection(web, a, b) : null;
    const finding = link ? linkText(web, link, copy) : copy(a && b ? "webSame" : "webUnknown");
    const linked = link && link.kind !== "none";
    left.show(a, b);
    right.show(b, a);
    for (const { kind, element } of choices) element.setAttribute("aria-pressed", String(kind === EXAMPLE[link?.kind]));
    said.textContent = linked ? finding + " " + copy("webRule") : finding;
    scene.set({
      sites: [a, b].map(id => web.nodes.get(id)), nodes: web.nodes, link,
      captions: link ? [
        [copy("webStepAsk")], [copy("webStepAgree")], [finding],
        linked ? [h("span", {}, finding), h("span", { class: "web-caption__rule" }, copy("webRule"))] : [finding],
      ] : [[finding]],
      stamp: link && copy(linked ? "webStampOne" : "webStampNone"),
    }, options);
  }
  function pick(next, other) {
    a = next;
    b = other;
    if (a && b) history.replaceState(null, "", webHref(a, b));
    draw({ quick: true });
  }
  draw({ still: snapshot?.done });

  // One robot per listed site. The red ones can ask another site; a click on one shows whom. The pickers above do the
  // same for a keyboard or a screen reader, which this picture leaves alone.
  const asking = sites.filter(site => web.asks.get(site.id).length > 0);
  const crowd = h("div", { class: "web-crowd__robots", "aria-hidden": "true" }, sites.map(site => {
    const asked = web.asks.get(site.id).find(known);
    if (asked) return h("a", { class: "web-bot web-bot--asks", href: webHref(site.id, asked), title: site.label, tabindex: -1 });
    return h("span", { class: "web-bot" + (asking.includes(site) ? " web-bot--asks" : ""), title: site.label });
  }));

  const help = h("details", { class: "legend web-help" },
    h("summary", { "aria-label": copy("webHelp"), title: copy("webHelp") }, "?"),
    h("div", { class: "legend__panel" },
      h("p", {}, copy("webHelpText")),
      h("p", {}, h("a", { href: web.directory, target: "_blank", rel: "noopener" },
        copy("webHelpSource", { count: sites.length, date: web.read })))));

  return {
    // The comparison on screen, for the clerk: the same data it gets from check_shared_source.
    comparison: () => (a && b ? compareSites(web, a, b) : null),
    // A language switch redraws the page. It does not play the scene again for someone who has seen it.
    snapshot: () => ({ done: scene.done() }),
    dispose: scene.dispose,
    element: h("div", { class: "page-width web-page" },
      h("section", { class: "web-hero" },
        h("h1", {}, copy("webTitle"), " ", h("span", { class: "web-accent" }, copy("webTitleAccent"))),
        h("div", { class: "web-card" }, help, scene.element, said),
        h("div", { class: "web-examples" }, choices.map(choice => choice.element))),
      h("section", { class: "web-crowd" },
        h("h2", {}, textParts(copy, "webCrowd", { count: h("strong", {}, asking.length), total: sites.length })),
        crowd)),
  };
}
