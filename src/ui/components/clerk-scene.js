import { button, h, shape } from "../dom.js";
import { figure } from "./figures.js";
import { icon } from "./icons.js";

/* The picture on top of the clerk's panel: the visitor and their key, the clerk, and the agent sites the clerk may ask.
   While the clerk works, the picture follows the assistant runtime's trace, so it shows who really asked whom. It uses
   the site's one rule for red: a red line leads to where an answer came from, and a red robot is a source. When one
   site got its answer from another, both lines end at one robot. */

// Across the picture, in percent.
const YOU = 13;
const KEY = 29.5;
const CLERK = 46;
const LOCK = 61;
const SITE = 83;
// Down the picture, in rem: a robot's size, and the room its first and last robot need for themselves and their names.
const ROBOT = 2.8;
const EDGE = 3.25;

const host = site => new URL(site.page).host;

/**
 * Read calls between sites from the runtime's trace, one event at a time. `read(event)` returns the call that changed,
 * as { from, to, state }, or null. The state is "asking", "answered" or "failed"; `from` and `to` are hosts, and `from`
 * is "" when the clerk itself asks. The trace names the page as the caller of every call, so the caller comes from the
 * call's parents: the nearest call above it is to the site that asks.
 */
export function callReader() {
  const spans = new Map();
  const caller = event => {
    for (let span = spans.get(event.parent); span; span = spans.get(span.parent)) {
      if (span.kind === "remote_call") return span.peerOrigin;
    }
    return "";
  };
  return function read(event) {
    const { phase, kind, id, parent, peerOrigin } = event;
    if (phase === "start") spans.set(id, { kind, parent, peerOrigin });
    const call = state => ({ from: caller(event), to: peerOrigin, state });
    if (kind === "consent" && event.decision === "declined") return call("failed");
    if (kind !== "remote_fetch" && kind !== "remote_call") return null;
    if (phase === "start") return call("asking");
    if (phase !== "end") return null;
    if (event.status === "error") return call("failed");
    // A site's files have arrived: the call to it comes next.
    return kind === "remote_call" ? call("answered") : null;
  };
}

/**
 * `sites` are the sites the clerk may ask, and `openKey()` shows where the key goes. label(copy) writes the picture's
 * words. The rest is what the assistant does: connect(hasKey), wait(host, waiting) while the visitor is asked whether
 * the clerk may contact a site, read(event) for each trace event, and clear() for a new chat.
 */
export function clerkScene(sites, openKey) {
  const height = EDGE * 2 + Math.max(5.2, (sites.length - 1) * 4.6);
  const middle = height / 2;
  const down = index => (sites.length === 1 ? middle : EDGE + index * (height - EDGE * 2) / (sites.length - 1));
  const at = (node, x, y) => {
    node.style.left = x + "%";
    node.style.top = y.toFixed(2) + "rem";
    return node;
  };
  const line = (d, css = "") => shape("path", { d, class: ("clerk-scene__line " + css).trim() });

  const words = { you: h("span", { class: "clerk-scene__name" }), clerk: h("span", { class: "clerk-scene__name" }) };
  const key = at(button(icon("key"), openKey, { class: "clerk-scene__mark clerk-scene__mark--key" }), KEY, middle);
  const lock = at(h("span", { class: "clerk-scene__mark clerk-scene__mark--lock", "aria-hidden": "true" }, icon("lock")), LOCK, middle);
  const robots = sites.map((site, index) => {
    const body = figure("ai", { look: index });
    const sign = h("span", { class: "clerk-scene__sign", "aria-hidden": "true" });
    const y = down(index);
    return {
      host: host(site), body, sign, y,
      line: line(`M${CLERK} ${middle}H${LOCK}C${LOCK + 9} ${middle} ${LOCK + 7} ${y} ${SITE} ${y}`),
      element: at(h("a", { class: "clerk-scene__who clerk-scene__who--site" + (index === 0 && sites.length > 1 ? " is-first" : ""), href: site.page, target: "_blank", rel: "noopener" },
        body, sign, h("span", { class: "clerk-scene__name" }, site.name)), SITE, y),
    };
  });
  const lines = shape("svg", { viewBox: `0 0 100 ${height}`, preserveAspectRatio: "none", class: "clerk-scene__lines", "aria-hidden": "true", focusable: "false" });
  lines.append(line(`M${YOU} ${middle}H${CLERK}`, "clerk-scene__line--key"), ...robots.map(robot => robot.line));
  const passes = h("div", { "aria-hidden": "true" });
  const stamp = h("span", { class: "decision clerk-scene__stamp", hidden: true });
  const said = h("p", { class: "sr-only", role: "status" });
  const element = h("div", { class: "clerk-scene", "data-key": "none" }, lines, passes,
    at(h("div", { class: "clerk-scene__who" }, figure("person", { look: 1 }), words.you), YOU, middle), key,
    at(h("div", { class: "clerk-scene__who clerk-scene__who--clerk" }, figure("clerk"), words.clerk), CLERK, middle), lock,
    robots.map(robot => robot.element), stamp, said);
  element.style.height = height + "rem";

  let copy = null;
  let read = callReader();
  let asked = ""; // The site a consent card asks about.
  const calls = new Map(); // The state of each call, by "from to".
  const state = (from, to) => calls.get(from + " " + to);

  // An arrow from the robot that asks to the one that answers it.
  function pass(from, to, how) {
    const length = Math.abs(to.y - from.y) - ROBOT;
    const long = length * 10;
    const svg = shape("svg", { viewBox: `0 0 16 ${long}`, class: "clerk-scene__pass is-" + how });
    const [start, end, side] = to.y < from.y ? [long - 2, 4, 5.4] : [2, long - 4, -5.4];
    svg.append(shape("path", { d: `M8 ${start}V${end}`, class: "clerk-scene__shaft" }), shape("path", { d: `M2.6 ${end + side}L8 ${end}L13.4 ${end + side}` }));
    svg.style.height = length + "rem";
    return at(svg, SITE, (from.y + to.y) / 2);
  }

  function draw() {
    const answered = to => robots.some(({ host: from }) => state(from, to) === "answered") || state("", to) === "answered";
    // A site that asked another one passed on what it heard there.
    const passedOn = robots.filter(from => state("", from.host) === "answered" && robots.some(to => state(from.host, to.host) === "answered"));
    let sources = 0;
    for (const robot of robots) {
      const { body, sign, line: own } = robot;
      const direct = state("", robot.host);
      const states = [direct, ...robots.map(({ host: from }) => state(from, robot.host))];
      const source = answered(robot.host) && !passedOn.includes(robot);
      sources += source ? 1 : 0;
      body.classList.toggle("fig--source", source);
      body.classList.toggle("fig--heard", !source);
      own.setAttribute("class", "clerk-scene__line" + (direct ? " is-" + direct : ""));
      const mark = asked === robot.host ? "ask" : states.includes("asking") ? "more" : states.includes("answered") ? "done" : states.includes("failed") ? "close" : "";
      if (sign.dataset.mark !== mark) {
        sign.dataset.mark = mark;
        sign.replaceChildren(...(mark ? [icon(mark)] : []));
      }
    }
    lock.classList.toggle("is-asking", asked !== "");
    passes.replaceChildren(...robots.flatMap(from => robots.filter(to => ["asking", "answered"].includes(state(from.host, to.host)))
      .map(to => pass(from, to, state(from.host, to.host)))));
    stamp.hidden = passedOn.length === 0;
    if (!copy) return;
    const count = copy(sources === 1 ? "oneSource" : "sources", { count: sources });
    stamp.textContent = stamp.hidden ? "" : count;
    const name = robot => sites[robots.indexOf(robot)].name;
    const text = passedOn.map(from => copy("clerkPassedOn", {
      asker: name(from), source: robots.filter(to => state(from.host, to.host) === "answered").map(name).join(", "),
    })).concat(passedOn.length > 0 ? count : []).join(" ");
    if (said.textContent !== text) said.textContent = text;
  }

  return {
    element,
    label(next) {
      copy = next;
      words.you.textContent = copy("clerkYou");
      words.clerk.textContent = copy("clerkName");
      key.setAttribute("aria-label", copy("clerkKey"));
      key.title = copy("clerkKey");
      lock.title = copy("clerkAgree");
      draw();
    },
    connect(hasKey) {
      element.dataset.key = hasKey ? "set" : "none";
    },
    wait(site, waiting) {
      asked = waiting ? site : "";
      draw();
    },
    read(event) {
      const call = read(event);
      if (!call) return;
      calls.set(call.from + " " + call.to, call.state);
      draw();
    },
    clear() {
      calls.clear();
      read = callReader();
      draw();
    },
  };
}
