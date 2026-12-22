import assert from "node:assert/strict";
import test from "node:test";
import { webIndex } from "../src/agent/web-map.js";
import { sceneLayout } from "../src/ui/components/ask-scene.js";
import { loadAgentWeb } from "../src/ui/data.js";
import { language } from "../src/ui/i18n.js";
import { webView } from "../src/ui/views/web.js";

// Just enough of a page for the agent web view: elements with children, attributes, text, events and animations.
class FakeElement {
  constructor(tag) {
    Object.assign(this, { tag, children: [], attributes: new Map(), listeners: new Map(), parent: null });
    this.classList = { add: name => this.setAttribute("class", `${this.getAttribute("class") ?? ""} ${name}`.trim()) };
  }

  setAttribute(name, value) { this.attributes.set(name, String(value)); }
  getAttribute(name) { return this.attributes.get(name) ?? null; }
  addEventListener(name, listener) { this.listeners.set(name, listener); }
  append(...nodes) { for (const node of nodes) this.children.push(this.own(node)); }
  replaceChildren(...nodes) { this.children = nodes.map(node => this.own(node)); }
  remove() { this.parent.children.splice(this.parent.children.indexOf(this), 1); }
  animate() { return { finished: new Promise(() => {}), cancel: () => {} }; }
  own(node) {
    if (typeof node === "object") node.parent = this;
    return node;
  }

  get textContent() { return this.children.map(child => (typeof child === "string" ? child : child.textContent)).join(""); }
  set textContent(text) { this.children = [text]; }
  all(test) {
    return this.children.filter(child => child instanceof FakeElement)
      .flatMap(child => [...(test(child) ? [child] : []), ...child.all(test)]);
  }

  allNamed(name) { return this.all(node => (node.getAttribute("class") ?? "").split(" ").includes(name)); }
  find(name) { return this.allNamed(name)[0]; }
  byId(id) { return this.all(node => node.getAttribute("id") === id)[0]; }
}

const site = (id, name, page = `https://${id}.example/`) => ({ id, name, page });
const map = {
  read: "2026-12-21",
  directory: "https://directory.example/",
  sites: [
    site("deadline-desk", "Deadline Desk"), site("spare-hours", "Spare Hours"), site("alone", "Alone"), site("closed", "Closed"),
    site("twin", "Twin", "https://one.example/twin/"), site("twin-2", "TWIN", "https://two.example/"), site("left", "Left"), site("right", "Right"),
    site("bounty", "Bounty"),
  ],
  others: [],
  asks: [["bounty", "deadline-desk"], ["left", "right"], ["right", "left"], ["spare-hours", "deadline-desk"]],
  unread: ["closed"],
};
const web = webIndex(map);

// Draws the view for one address and hands back its parts, with ways to pick a site and to press a button.
function open(route, check, { motion = false, hidden = false, snapshot } = {}) {
  const saved = { document: globalThis.document, history: globalThis.history, window: globalThis.window };
  const visited = [];
  const page = new FakeElement("document");
  globalThis.document = Object.assign(page, {
    hidden, createElement: tag => new FakeElement(tag), createElementNS: (namespace, tag) => new FakeElement(tag),
    createTextNode: String, removeEventListener: name => page.listeners.delete(name),
  });
  globalThis.history = { replaceState: (state, title, href) => visited.push(href) };
  globalThis.window = { matchMedia: () => ({ matches: !motion }) };
  try {
    const view = webView(web, route, language("en"), "en", snapshot);
    const { element } = view;
    const press = node => node.listeners.get("click")();
    check({
      ...view, page, visited, press,
      picked: id => element.byId(id).all(node => node.selected).map(node => node.textContent)[0],
      pick: (id, value) => element.byId(id).listeners.get("change")({ currentTarget: { value } }),
      said: () => element.find("web-sentence").textContent,
      step: () => Number(element.find("web-scene").getAttribute("data-step")),
      caption: () => element.find("web-caption").all(node => node.getAttribute("data-on") === "true").map(node => node.textContent).join(),
      control: element.find("web-scene__control"),
      pressed: () => element.allNamed("web-example").filter(node => node.getAttribute("aria-pressed") === "true").map(node => node.textContent),
    });
    view.dispose();
    assert.equal(page.listeners.size, 0, "a page that is left stops listening");
  } finally {
    Object.assign(globalThis, saved);
  }
}

const RULE = " Count one source, not two.";

// Lets time pass in short ticks, since a timer set during a tick only runs in a later one.
function wait(t, milliseconds, each = () => {}) {
  for (let time = 0; time < milliseconds; time += 50) {
    each();
    t.mock.timers.tick(50);
  }
}

test("the agent web page opens on a linked pair, and each new pick is said in the same live region", () => {
  open({ a: null, b: null }, ({ element, comparison, picked, pick, visited, said, pressed }) => {
    assert.deepEqual([picked("web-first"), picked("web-second")], ["Spare Hours", "Deadline Desk"]);
    assert.equal(said(), "Spare Hours can ask Deadline Desk." + RULE);
    assert.equal(said(), comparison().finding + RULE, "the clerk reads the comparison the visitor sees");
    assert.equal(element.find("web-stamp").textContent, "1 source");
    assert.deepEqual(pressed(), ["One asks the other"]);
    const region = element.find("web-sentence");
    assert.equal(region.getAttribute("aria-live"), "polite");
    pick("web-second", "alone");
    assert.equal(element.find("web-sentence"), region, "a screen reader follows one element");
    assert.equal(said(), "No visible link between them. They could still share a source.", "nothing to count twice");
    assert.equal(element.find("web-stamp").textContent, "No link found");
    assert.deepEqual(pressed(), ["No link found"]);
    assert.deepEqual(visited, ["#/web?a=spare-hours&b=alone"]);
    assert.deepEqual([comparison().other.name, comparison().linked], ["Alone", false]);
    const taken = element.byId("web-first").all(node => node.getAttribute("value") === "alone")[0];
    assert.equal(taken.disabled, true, "a site cannot be compared with itself");
  });
});

test("the examples show each answer the map can give, and only the sites that can ask another are red", () => {
  open({ a: null, b: null }, ({ element, press, said, visited }) => {
    const examples = element.allNamed("web-example");
    assert.deepEqual(examples.map(node => node.textContent), ["One asks the other", "Both ask a third", "No link found"]);
    press(examples[1]);
    assert.equal(said(), "Both can ask Deadline Desk." + RULE);
    assert.equal(element.find("web-name--third").textContent, "Deadline Desk");
    assert.deepEqual(visited, ["#/web?a=spare-hours&b=bounty"]);
    assert.deepEqual(element.allNamed("web-bot--asks").map(node => node.getAttribute("title")), ["Bounty", "Left", "Right", "Spare Hours"]);
    assert.equal(element.find("web-crowd").all(node => node.tag === "h2")[0].textContent, "4 of 9 AI sites can ask another.");
  });
});

test("a link to a site the directory does not list answers for no other pair until the visitor picks one", () => {
  open({ a: "gone", b: "deadline-desk" }, ({ element, comparison, picked, pick, visited, said, step, control }) => {
    assert.equal(comparison(), null);
    assert.deepEqual([picked("web-first"), picked("web-second")], ["Pick a site", "Deadline Desk"]);
    assert.match(said(), /not in the directory/);
    assert.deepEqual([step(), control.hidden, element.find("web-stamp").textContent], [0, true, ""]);
    pick("web-first", "spare-hours");
    assert.equal(said(), "Spare Hours can ask Deadline Desk." + RULE);
    assert.deepEqual(visited, ["#/web?a=spare-hours&b=deadline-desk"]);
  });
});

test("the page says when a file could not be read, when two sites can ask each other, and which of two namesakes is meant", () => {
  open({ a: "closed", b: "alone" }, ({ said }) => {
    assert.equal(said(), "The network file of Closed could not be read, so a link may be missing.");
  });
  open({ a: "left", b: "right" }, ({ element, said }) => {
    assert.equal(said(), "Left and Right can ask each other." + RULE);
    assert.deepEqual([element.allNamed("web-hop").length, element.allNamed("web-hop__arrow").length], [1, 2], "one line with an arrow at each end");
  });
  open({ a: "twin", b: "twin-2" }, ({ picked }) => {
    assert.deepEqual([picked("web-first"), picked("web-second")], ["Twin (one.example/twin)", "TWIN (two.example)"]);
  });
});

test("the scene asks, hears two answers, shows the link and counts, and can be skipped and played again", t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  open({ a: null, b: null }, ({ element, press, step, caption, control, snapshot }) => {
    const told = [];
    wait(t, 8000, () => told.at(-1) !== caption() && told.push(caption()));
    assert.deepEqual(told, ["You ask two AI sites.", "Same answer. Two votes?", "Spare Hours can ask Deadline Desk.",
      "Spare Hours can ask Deadline Desk.Count one source, not two."]);
    assert.deepEqual([step(), snapshot().done, control.getAttribute("aria-label")], [4, true, "Play again"]);
    press(control);
    assert.deepEqual([step(), snapshot().done, control.getAttribute("aria-label")], [0, false, "Skip to the end"]);
    press(control);
    assert.deepEqual([step(), control.getAttribute("aria-label")], [4, "Play again"]);
    press(element.allNamed("web-example")[2]);
    assert.equal(step(), 2, "after a new pick both answers are in, and only the link is new");
    wait(t, 3000);
    assert.equal(step(), 4);
  }, { motion: true });
});

test("the scene shows only its end with reduced motion or after a language switch, and waits in a hidden tab", t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  open({ a: null, b: null }, ({ step, control }) => assert.deepEqual([step(), control.hidden], [4, true]));
  open({ a: null, b: null }, ({ step, control }) => assert.deepEqual([step(), control.hidden], [4, false]), { motion: true, snapshot: { done: true } });
  open({ a: null, b: null }, ({ page, step }) => {
    wait(t, 8000);
    assert.equal(step(), 0);
    page.hidden = false;
    page.listeners.get("visibilitychange")();
    wait(t, 8000);
    assert.equal(step(), 4);
  }, { motion: true, hidden: true });
});

test("a link is drawn from each site that asks to the source, through the sites between", () => {
  const ends = hops => [hops[0][0][0], hops.at(-1)[3][0]].map(x => (x < 320 ? "left" : "right"));
  const asks = path => sceneLayout({ kind: "asks", path }, "a");
  assert.deepEqual(ends(asks(["a", "b"]).routes[0]), ["left", "right"]);
  assert.deepEqual(asks(["a", "b"]).roles, { left: "heard", right: "source" });
  assert.deepEqual(ends(asks(["b", "a"]).routes[0]), ["right", "left"]);
  assert.deepEqual(asks(["b", "a"]).roles, { left: "source", right: "heard" });
  const long = asks(["b", "m", "n", "a"]);
  assert.equal(long.routes[0].length, 3);
  assert.deepEqual(long.between.map(({ id }) => id), ["m", "n"]);
  assert.ok(long.between[0].x > long.between[1].x, "the first site asked is next to the asker");
  const shared = sceneLayout({ kind: "shared", via: "s", left: ["a", "s"], right: ["b", "m", "n", "s"] }, "a");
  assert.deepEqual([shared.third, shared.routes.map(hops => hops.length)], ["s", [1, 3]]);
  assert.deepEqual(shared.between.map(({ id, crowded }) => [id, crowded]), [["m", true], ["n", true]]);
  assert.deepEqual(sceneLayout({ kind: "none", unread: [] }, "a").routes, []);
});

test("a map that could not be read is read again the next time it is asked for, and then kept", async () => {
  let reads = 0;
  const answer = response => async () => { reads++; return response; };
  await assert.rejects(loadAgentWeb(answer(new Response("", { status: 503 }))));
  const read = await loadAgentWeb(answer(Response.json(map)));
  assert.equal(read.nodes.get("deadline-desk").label, "Deadline Desk");
  assert.equal(await loadAgentWeb(answer(new Response("", { status: 503 }))), read);
  assert.equal(reads, 2);
});
