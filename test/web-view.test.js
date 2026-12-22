import assert from "node:assert/strict";
import test from "node:test";
import { webIndex } from "../src/agent/web-map.js";
import { loadAgentWeb } from "../src/ui/data.js";
import { language } from "../src/ui/i18n.js";
import { webView } from "../src/ui/views/web.js";

// Just enough of a page for the agent web view: elements with children, attributes, text and change events.
class FakeElement {
  constructor(tag) {
    Object.assign(this, { tag, children: [], attributes: new Map(), listeners: new Map(), parent: null });
  }

  setAttribute(name, value) { this.attributes.set(name, String(value)); }
  getAttribute(name) { return this.attributes.get(name) ?? null; }
  addEventListener(name, listener) { this.listeners.set(name, listener); }
  append(...nodes) { for (const node of nodes) this.children.push(this.own(node)); }
  prepend(...nodes) { this.children.unshift(...nodes.map(node => this.own(node))); }
  remove() { this.parent.children.splice(this.parent.children.indexOf(this), 1); }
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

  find(name) { return this.all(node => (node.getAttribute("class") ?? "").split(" ").includes(name))[0]; }
  byId(id) { return this.all(node => node.getAttribute("id") === id)[0]; }
}

const site = (id, name, page = `https://${id}.example/`) => ({ id, name, page });
const map = {
  read: "2026-12-21",
  directory: "https://directory.example/",
  sites: [
    site("deadline-desk", "Deadline Desk"), site("spare-hours", "Spare Hours"), site("alone", "Alone"), site("closed", "Closed"),
    site("twin", "Twin", "https://one.example/twin/"), site("twin-2", "TWIN", "https://two.example/"), site("left", "Left"), site("right", "Right"),
  ],
  others: [],
  asks: [["spare-hours", "deadline-desk"], ["left", "right"], ["right", "left"]],
  unread: ["closed"],
};
const web = webIndex(map);

// Draws the view for one address and hands back its parts, with a way to pick a site as a visitor would.
function open(route, check) {
  const saved = { document: globalThis.document, history: globalThis.history };
  const visited = [];
  globalThis.document = {
    createElement: tag => new FakeElement(tag), createElementNS: (namespace, tag) => new FakeElement(tag), createTextNode: String,
  };
  globalThis.history = { replaceState: (state, title, href) => visited.push(href) };
  try {
    const { element, comparison } = webView(web, route, language("en"), "en");
    const picked = id => element.byId(id).all(node => node.getAttribute("selected") !== null).map(node => node.textContent)[0];
    const pick = (id, value) => element.byId(id).listeners.get("change")({ currentTarget: { value } });
    check({ element, comparison, picked, pick, visited, said: () => element.find("web-sentence").textContent });
  } finally {
    Object.assign(globalThis, saved);
  }
}

test("the agent web page opens on a linked pair, and each new pick is said in the same live region", () => {
  open({ a: null, b: null }, ({ element, comparison, picked, pick, visited, said }) => {
    assert.deepEqual([picked("web-first"), picked("web-second")], ["Spare Hours", "Deadline Desk"]);
    assert.equal(said(), "Spare Hours can ask Deadline Desk.");
    assert.equal(comparison().finding, said(), "the clerk reads the comparison the visitor sees");
    const region = element.find("web-sentence");
    assert.equal(region.getAttribute("aria-live"), "polite");
    pick("web-second", "alone");
    assert.equal(element.find("web-sentence"), region, "a screen reader follows one element");
    assert.equal(element.all(node => node.tag === "ol" && node.getAttribute("class") === "web-chain").length, 1);
    assert.equal(element.all(node => node.tag === "strong").length, 1);
    assert.match(said(), /^Neither network file names the other/);
    assert.deepEqual(visited, ["#/web?a=spare-hours&b=alone"]);
    assert.deepEqual([comparison().other.name, comparison().linked], ["Alone", false]);
  });
});

test("a link to a site the directory does not list answers for no other pair until the visitor picks one", () => {
  open({ a: "gone", b: "deadline-desk" }, ({ element, comparison, picked, pick, visited, said }) => {
    assert.equal(comparison(), null);
    assert.deepEqual([picked("web-first"), picked("web-second")], ["Pick a site", "Deadline Desk"]);
    assert.match(said(), /not in the directory/);
    assert.equal(element.find("web-chain"), undefined);
    pick("web-first", "spare-hours");
    assert.equal(said(), "Spare Hours can ask Deadline Desk.");
    assert.deepEqual(visited, ["#/web?a=spare-hours&b=deadline-desk"]);
  });
});

test("the page says when a file could not be read, when two sites can ask each other, and which of two namesakes is meant", () => {
  open({ a: "closed", b: "alone" }, ({ said }) => {
    assert.equal(said(), "The network file of Closed could not be read, so a link may be missing.");
  });
  open({ a: "left", b: "right" }, ({ element, said }) => {
    assert.equal(said(), "Left and Right can ask each other.");
    assert.equal(element.find("web-hop--both").all(node => node.tag === "path").length, 3, "an arc with an arrow at each end");
  });
  open({ a: "twin", b: "twin-2" }, ({ picked }) => {
    assert.deepEqual([picked("web-first"), picked("web-second")], ["Twin (one.example/twin)", "TWIN (two.example)"]);
  });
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
