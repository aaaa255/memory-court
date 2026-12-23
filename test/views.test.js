import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import caseIndex from "../cases/index.json" with { type: "json" };
import { claimsFrom } from "../src/agent/counter.js";
import { webIndex } from "../src/agent/web-map.js";
import { weighEvidence } from "../src/agent/weigh.js";
import { judgeInfo, load } from "../src/engine/index.js";
import { sourceCounter } from "../src/ui/components/source-counter.js";
import { loadAgentWeb } from "../src/ui/data.js";
import { language, translate } from "../src/ui/i18n.js";
import { locales } from "../src/ui/locales/index.js";
import { agentsView } from "../src/ui/views/agents.js";
import { caseView } from "../src/ui/views/case.js";
import { countView } from "../src/ui/views/count.js";
import { docketView } from "../src/ui/views/docket.js";
import { homeView } from "../src/ui/views/home.js";
import { judgesView } from "../src/ui/views/judges.js";
import { notFoundView } from "../src/ui/views/not-found.js";
import { webView } from "../src/ui/views/web.js";

// Just enough of a page for the views: elements with children, attributes, classes, text, values, events, focus and
// animations.
class FakeElement {
  constructor(tag) {
    Object.assign(this, { tag, children: [], attributes: new Map(), listeners: new Map(), parent: null, style: { setProperty() {} }, clientWidth: 0 });
    const names = () => (this.getAttribute("class") ?? "").split(" ").filter(Boolean);
    const set = (name, on) => this.setAttribute("class", [...names().filter(item => item !== name), ...(on ? [name] : [])].join(" "));
    this.classList = {
      add: (...added) => { for (const name of added) set(name, true); },
      remove: name => set(name, false),
      contains: name => names().includes(name),
      toggle: (name, on = !names().includes(name)) => set(name, on),
    };
  }

  setAttribute(name, value) { this.attributes.set(name, String(value)); }
  getAttribute(name) { return this.attributes.get(name) ?? null; }
  removeAttribute(name) { this.attributes.delete(name); }
  addEventListener(name, listener) { this.listeners.set(name, listener); }
  append(...nodes) { for (const node of nodes) this.children.push(this.own(node)); }
  replaceChildren(...nodes) { this.children = nodes.map(node => this.own(node)); }
  remove() { this.parent.children.splice(this.parent.children.indexOf(this), 1); }
  replaceWith(node) { this.parent.children.splice(this.parent.children.indexOf(this), 1, this.parent.own(node)); }
  contains(node) { return node === this || this.all(child => child === node).length > 0; }
  cloneNode() {
    const copy = new FakeElement(this.tag);
    for (const [name, value] of this.attributes) copy.setAttribute(name, value);
    copy.append(...this.children.map(child => (typeof child === "string" ? child : child.cloneNode())));
    return copy;
  }

  focus() { document.activeElement = this; }
  // Nothing has a place on this page, and nothing can be drawn.
  getBoundingClientRect() { return { left: 0, top: 0, width: 0, height: 0, right: 0, bottom: 0 }; }
  getContext() { return null; }
  animate() { return { finished: new Promise(() => {}), cancel: () => {} }; }
  own(node) {
    if (typeof node === "object") node.parent = this;
    return node;
  }

  get parentNode() { return this.parent; }
  get textContent() { return this.children.map(child => (typeof child === "string" ? child : child.textContent)).join(""); }
  set textContent(text) { this.children = [text]; }
  get value() { return this.typed ?? (this.tag === "textarea" ? this.textContent : this.getAttribute("value") ?? ""); }
  set value(text) { this.typed = text; }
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

// Runs `check` with a fake page in place of the browser's, and with whatever else `more` puts there.
function onPage(more, check) {
  const page = new FakeElement("document");
  const fake = {
    document: Object.assign(page, {
      createElement: tag => new FakeElement(tag), createElementNS: (namespace, tag) => new FakeElement(tag),
      createTextNode: String, removeEventListener: name => page.listeners.delete(name),
    }),
    ...more,
  };
  const saved = Object.fromEntries(Object.keys(fake).map(name => [name, globalThis[name]]));
  Object.assign(globalThis, fake);
  try {
    return check(page);
  } finally {
    Object.assign(globalThis, saved);
  }
}

// Draws the AI map's page for one address and hands back its parts, with ways to pick a site and to press a button.
// The fake canvas cannot draw, so what is left is what the page says.
function open(route, check, { motion = false, snapshot } = {}) {
  const visited = [];
  onPage({
    history: { replaceState: (state, title, href) => visited.push(href) },
    window: { matchMedia: () => ({ matches: !motion }) },
  }, () => {
    const view = webView(web, route, language("en"), "en", snapshot);
    const { element } = view;
    const text = name => element.find(name).textContent;
    check({
      ...view, visited, press: node => node.listeners.get("click")(),
      picked: () => element.allNamed("pick__shown").map(node => node.textContent),
      pick: (id, value) => element.byId(id).listeners.get("change")({ currentTarget: { value } }),
      said: () => text("web-sentence"),
      stamp: () => text("pair__stamp"),
      between: () => text("pair__link"),
      shows: () => element.find("web-card").getAttribute("data-view"),
      examples: element.find("tools").allNamed("tool"),
      pressed: () => element.allNamed("tool").filter(node => node.getAttribute("aria-pressed") === "true").map(node => node.textContent),
    });
    view.dispose();
  });
}

class Observer {
  observe() {}
  disconnect() {}
}

test("every page draws in each language with all its texts, and a replay through all its steps", async () => {
  const cases = await Promise.all(caseIndex.map(async ({ id }) =>
    load(JSON.parse(await readFile(new URL(`../cases/${id}/case.json`, import.meta.url), "utf8"))).case));
  const page = {
    ResizeObserver: Observer, IntersectionObserver: Observer, requestAnimationFrame: () => 0, cancelAnimationFrame() {},
    window: { matchMedia: () => ({ matches: true }) }, history: { replaceState() {} },
  };
  for (const locale of Object.keys(locales)) {
    const copy = (key, values) => {
      assert.ok(Object.hasOwn(locales[locale], key), `${locale} has no text "${key}"`);
      return translate(locale, key, values);
    };
    const check = draw => onPage(page, () => {
      const view = draw();
      const nodes = view.element.all(() => true);
      const texts = nodes.flatMap(node => [...node.children.filter(child => typeof child === "string"), ...["aria-label", "title", "placeholder"].map(name => node.getAttribute(name) ?? "")]);
      for (const text of texts) assert.doesNotMatch(text, /undefined|null|NaN|\[object|\{\w+\}/, locale);
      assert.equal(nodes.filter(node => node.tag === "h1").length, 1, "one heading names the page");
      // A button or link that shows only an icon says what it is.
      for (const node of nodes.filter(({ tag, hidden, attributes }) => ["a", "button", "summary"].includes(tag) && !hidden && !attributes.has("hidden"))) {
        assert.ok(node.textContent.trim() || node.getAttribute("aria-label"), `${locale}: a nameless ${node.tag}.${node.getAttribute("class")}`);
      }
      view.dispose?.();
      return view;
    });
    for (const example of [undefined, "library", "bridge", "exam", "robots"]) check(() => homeView(copy, { example }, { count() {}, openClerk() {} }));
    check(() => agentsView(copy, locale, { loadWeb: async () => web, loadCases: async () => cases }));
    check(() => countView(copy, {}, () => {}));
    check(() => webView(web, { a: null, b: null }, copy, locale));
    check(() => docketView(cases, locale, copy));
    check(() => judgesView(cases, locale, copy));
    check(() => notFoundView(copy));
    for (const caseData of cases) {
      caseData.exhibits.forEach((exhibit, step) => check(() => {
        const view = caseView(caseData, { step: exhibit.id, left: "gullible", right: "latest" }, locale, copy);
        assert.equal(view.element.allNamed("stage__node").length, caseData.exhibits.length);
        assert.equal(view.control.state().step, step);
        return view;
      }));
      // Every what-if the last exhibit offers can be drawn too.
      check(() => {
        const view = caseView(caseData, {}, locale, copy);
        assert.deepEqual(view.control.edit(caseData.exhibits.at(-1).id, "remove"), { ok: true });
        assert.equal(view.control.state().edits, 1);
        return view;
      });
    }
  }
});

const RULE = " Count one source, not two.";

test("the AI map opens on a linked pair, and each new pick is said in the same live region", () => {
  open({ a: null, b: null }, ({ element, comparison, picked, pick, visited, said, stamp, between, pressed }) => {
    assert.deepEqual(picked(), ["Spare Hours", "Deadline Desk"]);
    assert.equal(said(), "Spare Hours can ask Deadline Desk." + RULE);
    assert.equal(said(), comparison().finding + RULE, "the clerk reads the comparison the visitor sees");
    assert.deepEqual([between(), stamp()], ["asks", "1 source"]);
    assert.deepEqual(pressed(), ["One asks the other"]);
    const region = element.find("web-sentence");
    assert.equal(region.getAttribute("aria-live"), "polite");
    pick("web-second", "alone");
    assert.equal(element.find("web-sentence"), region, "a screen reader follows one element");
    assert.equal(said(), "No visible link between them. They could still share a source.", "nothing to count twice");
    assert.deepEqual([picked(), between(), stamp()], [["Spare Hours", "Alone"], "", "No link"]);
    assert.deepEqual(pressed(), ["No link"]);
    assert.deepEqual(visited, ["#/web?a=spare-hours&b=alone"]);
    assert.deepEqual([comparison().other.name, comparison().linked], ["Alone", false]);
    const taken = element.byId("web-first").all(node => node.getAttribute("value") === "alone")[0];
    assert.equal(taken.disabled, true, "a site cannot be compared with itself");
  });
});

test("the examples show each answer the map can give, and the page says how many sites can ask another", () => {
  open({ a: null, b: null }, ({ element, examples, press, said, stamp, between, visited }) => {
    assert.deepEqual(examples.map(node => node.textContent), ["One asks the other", "Both ask a third", "No link"]);
    press(examples[1]);
    assert.equal(said(), "Both can ask Deadline Desk." + RULE);
    assert.deepEqual([between(), stamp()], ["", "1 source"], "the picture shows who asks whom");
    assert.deepEqual(visited, ["#/web?a=spare-hours&b=bounty"]);
    assert.equal(element.find("web-fact").textContent, "4 of 9 AI sites can ask another");
  });
});

test("a link to a site the directory does not list answers for no other pair until the visitor picks one", () => {
  open({ a: "gone", b: "deadline-desk" }, ({ comparison, picked, pick, visited, said, stamp, pressed }) => {
    assert.equal(comparison(), null);
    assert.deepEqual(picked(), ["Pick a site", "Deadline Desk"]);
    assert.match(said(), /not in the directory/);
    assert.deepEqual([stamp(), pressed()], ["?", []]);
    pick("web-first", "spare-hours");
    assert.equal(said(), "Spare Hours can ask Deadline Desk." + RULE);
    assert.deepEqual(visited, ["#/web?a=spare-hours&b=deadline-desk"]);
  });
});

test("the page says when a file could not be read, when two sites can ask each other, and which of two namesakes is meant", () => {
  open({ a: "closed", b: "alone" }, ({ said }) => {
    assert.equal(said(), "The network file of Closed could not be read, so a link may be missing.");
  });
  open({ a: "left", b: "right" }, ({ said, between, stamp }) => {
    assert.equal(said(), "Left and Right can ask each other." + RULE);
    assert.deepEqual([between(), stamp()], ["ask each other", "1 source"]);
  });
  open({ a: "twin", b: "twin-2" }, ({ picked }) => {
    assert.deepEqual(picked(), ["Twin (one.example/twin)", "TWIN (two.example)"]);
  });
});

test("the whole map shows first, then the pair, and one button steps back and returns", t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const step = element => element.find("web-step");
  open({ a: null, b: null }, ({ element, press, shows, examples }) => {
    assert.deepEqual([shows(), step(element).getAttribute("aria-label")], ["whole", "Back to the pair"]);
    t.mock.timers.tick(3000);
    assert.deepEqual([shows(), step(element).getAttribute("aria-label")], ["pair", "Show the whole map"]);
    press(step(element));
    assert.deepEqual([shows(), step(element).getAttribute("aria-label")], ["whole", "Back to the pair"]);
    press(examples[2]);
    assert.equal(shows(), "pair", "a new pair is shown close up");
  }, { motion: true });
  open({ a: null, b: null }, ({ element, press, shows }) => {
    press(step(element));
    assert.equal(shows(), "pair", "nobody has to wait for the first pair");
    t.mock.timers.tick(3000);
    press(step(element));
    assert.equal(shows(), "whole");
  }, { motion: true });
  open({ a: null, b: null }, ({ shows }) => assert.equal(shows(), "pair", "with reduced motion the pair is there at once"));
  open({ a: null, b: null }, ({ shows }) => assert.equal(shows(), "pair", "and after a language switch"), { motion: true, snapshot: { done: true } });
});

// The home page, with ways to type in its box, to press a button and to see who sits behind the box.
function home(store, locale, check, { motion = false, hidden = false } = {}) {
  const done = [];
  onPage({ window: { matchMedia: () => ({ matches: !motion }), addEventListener() {} }, requestAnimationFrame() {}, cancelAnimationFrame() {} }, () => {
    document.hidden = hidden;
    const view = homeView(language(locale), store, { count: claims => done.push(claims), openClerk: (question = "") => done.push("clerk: " + question) });
    const { element, box } = view;
    check({
      element, done, store,
      type(text) {
        box.text.value = text;
        box.text.listeners.get("input")();
      },
      key(key, more = {}) {
        const event = { key, prevented: false, preventDefault() { this.prevented = true; }, ...more };
        box.text.listeners.get("keydown")(event);
        return event.prevented;
      },
      press: name => element.all(node => node.tag === "button").find(node => [node.textContent, node.getAttribute("aria-label")].includes(name)).listeners.get("click")(),
      send: () => element.find("hear__bench").listeners.get("submit")({ preventDefault() {} }),
      sum: () => element.find("hear__result").textContent.replace(/\s+/g, " ").trim(),
      // Each seat's name, with a star for a source and a question mark for a voice that does not say how it knows.
      seated: () => element.allNamed("seat").map(seat => seat.textContent.trim() + (seat.allNamed("is-source").length > 0 ? "*" : "") + (seat.find("seat__badge") ? "?" : "")),
      state: () => element.find("hear").getAttribute("data-state"),
      look() {
        document.hidden = false;
        document.listeners.get("visibilitychange")();
      },
      hint: () => box.text.getAttribute("placeholder"),
      go: () => element.find("hear__go").textContent,
      pressed: () => element.find("tools").children.filter(node => node.getAttribute("aria-pressed") === "true").map(node => node.textContent),
    });
    view.dispose();
  });
}

test("the home page reads what the visitor heard as they type, and hands it to the counter", () => {
  home({}, "en", ({ type, key, send, sum, seated, state, go, done, press, store, element }) => {
    type("The library is closed today");
    assert.deepEqual([state(), sum(), go(), seated()], ["said", "Who told you?", "Count", ["?", "?", "?"]], "nobody is named yet");
    assert.equal(key("Enter"), true);
    assert.deepEqual(done.pop(), [{ text: "The library is closed today", voices: [] }]);
    assert.equal(key("Enter", { shiftKey: true }), false, "with Shift it begins a new line");
    assert.equal(key("Enter", { isComposing: true }), false, "and it may only end a word typed with an input method");
    assert.equal(done.length, 0);

    type("Ana: The library is closed, I'm at the door\nBo: Ana says it's closed\nCy: the city website says so");
    assert.deepEqual([state(), sum(), go()], ["read", "3 voices 2 sources", "Look closer"]);
    assert.deepEqual(seated(), ["Ana*", "Bo", "Cy", "City website*"], "a source that is not among them sits next to whoever names it");
    assert.equal(element.find("hear__lines").children.length, 2, "Bo's line goes to Ana, and Cy's to the website");
    send();
    assert.deepEqual(done.pop()[0].voices.map(voice => voice.how), ["own", "voice", "else"]);

    const lines = element.find("hear__lines").children[0];
    type(store.text + "!");
    assert.equal(element.find("hear__lines").children[0], lines, "nothing moves that did not change");
    press("Clear");
    assert.deepEqual([state(), store.text, sum(), go(), seated()], ["empty", "", "", "Count", ["?", "?", "?"]]);
  });
});

test("an untouched box tells an example by itself, one message at a time", t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const told = translate("en", "exampleTalk.library").split("\n");
  const store = {};
  home(store, "en", ({ state, hint, sum, seated, go, send, done }) => {
    for (const [at, [count, seats]] of [["1 voice 1 source", ["Ana*", "?", "?"]], ["2 voices 1 source", ["Ana*", "Bo", "?"]], ["3 voices 1 source", ["Ana*", "Bo", "My AI"]]].entries()) {
      assert.deepEqual([state(), hint(), sum(), seated()], ["example", told.slice(0, at + 1).join("\n"), count, seats]);
      t.mock.timers.tick(1100);
    }
    t.mock.timers.tick(9000);
    assert.deepEqual([sum(), go(), store.text], ["3 voices 1 source", "Paste yours", ""], "it stays, and is no text of the visitor's");
    send();
    assert.deepEqual([state(), hint(), sum(), go(), done], ["empty", "What did you hear? Paste it here.", "", "Count", []], "it makes room for theirs");
  }, { motion: true });
  home(store, "zh", ({ sum, seated }) => assert.deepEqual([sum(), seated()], ["听到 3 次 1 个来源", ["小王*", "小李", "我的 AI"]], "it plays once, and then stands there at once"), { motion: true });
  home({}, "en", ({ state, sum }) => assert.deepEqual([state(), sum()], ["example", "3 voices 1 source"], "as it does for whoever asks for less motion"));
  home({}, "en", ({ press, state, pressed }) => {
    press("Exam");
    t.mock.timers.tick(9000);
    assert.deepEqual([state(), pressed()], ["read", ["Exam"]], "it stops for another example");
  }, { motion: true });
  home({}, "en", ({ sum, look }) => {
    t.mock.timers.tick(9000);
    assert.equal(sum(), "1 voice 1 source", "in a tab behind another it waits");
    look();
    t.mock.timers.tick(1100);
    assert.equal(sum(), "2 voices 1 source");
  }, { motion: true, hidden: true });
});

test("a question put in the box goes to the clerk", () => {
  home({}, "en", ({ type, key, sum, seated, state, go, done }) => {
    type("What can I ask here?");
    assert.deepEqual([state(), sum(), go(), seated()], ["asks", "This box counts. The clerk answers.", "Ask the clerk", ["Clerk"]]);
    key("Enter");
    assert.deepEqual(done, ["clerk: What can I ask here?"]);
    type("Ana: Is the library closed?\nBo: It's closed, I'm at the door");
    assert.deepEqual([state(), seated()], ["read", ["Bo*"]], "a conversation with a question in it is still a conversation");
  });
});

test("two sides of a matter sit apart on the home page, each with its own count", () => {
  home({}, "en", ({ type, sum, seated }) => {
    type("Ana: The concert is cancelled\nBo: No, it's not cancelled, I'm at the venue\nCy: Bo says it's on");
    assert.deepEqual(seated(), ["Ana?", "\u2260", "Bo*", "Cy"]);
    assert.equal(sum(), "1 voice 1 source \u2260 2 voices 1 source");
    type("Ana: Dinner is at 6 pm\nBo: 7 pm\nCy: 8 pm, I was there");
    assert.deepEqual(seated(), ["Ana?", "\u2260", "Bo?", "\u2260", "Cy*"], "and so do three");
  });
  home({}, "en", ({ element, type, sum, seated }) => {
    type("Eli: The pool is closed, it's on the city website\nFay: City website says it's closed");
    assert.deepEqual([seated(), sum()], [["Eli", "City website*", "Fay"], "2 voices 1 source"], "one page, however it is written");
    assert.equal(element.find("hear__lines").children.length, 2);
  });
});

test("the box keeps its text, and an example follows the page's language", () => {
  const store = {};
  home(store, "en", ({ press, pressed, sum, type }) => {
    for (const [name, end] of [["Library", "3 voices 1 source"], ["Bridge", "3 voices 3 sources"], ["Exam", "3 voices Max 2 sources"], ["Two chatbots", "2 voices 1 source"]]) {
      press(name);
      assert.deepEqual([pressed(), sum()], [[name], end]);
    }
    type("My sister told me the pool is closed");
    assert.deepEqual(pressed(), [], "what the visitor types is no example");
  });
  home(store, "zh", ({ seated, press }) => {
    assert.deepEqual(seated(), ["My sister?"]);
    press("图书馆");
  });
  home(store, "en", ({ seated, pressed }) => assert.deepEqual([seated(), pressed()], [["Ana*", "Bo", "My AI"], ["Library"]]));
});

test("the home page leads to everything the site does, and software that looks for the chat passes its box by", () => {
  home({}, "en", ({ element, press, done }) => {
    const features = element.allNamed("feature");
    assert.deepEqual(features.map(node => node.getAttribute("href")), ["#/count", "#/web", "#/docket", "#/judges", null, "#/agents"]);
    press("Ask the clerk Let an AI count for you");
    assert.equal(done.pop(), "clerk: ");
    // The conformance check takes a text area for a chat box, unless its name is one for something else.
    const field = element.find("hear__text");
    assert.equal(field.getAttribute("name"), "search");
    for (const name of ["placeholder", "aria-label"]) assert.doesNotMatch(field.getAttribute(name), /\b(ask|message|chat|question|prompt|type|say|write|request)\b/i);
  });
});

test("the page for agents plays each question with the answer another site's agent gets", async () => {
  const cases = [load(JSON.parse(await readFile(new URL("../cases/release-fork/case.json", import.meta.url), "utf8"))).case];
  const settle = async () => { for (let turn = 0; turn < 12; turn++) await null; };
  const page = new FakeElement("document");
  const fake = {
    document: Object.assign(page, { createElement: tag => new FakeElement(tag), createElementNS: (namespace, tag) => new FakeElement(tag), createTextNode: String }),
    window: { matchMedia: () => ({ matches: true }) },
  };
  const saved = Object.fromEntries(Object.keys(fake).map(name => [name, globalThis[name]]));
  Object.assign(globalThis, fake);
  try {
    const open = loaders => agentsView(language("en"), "en", loaders).element;
    const ask = async (element, name) => {
      element.all(node => node.tag === "button").find(node => node.textContent === name).listeners.get("click")();
      await settle();
      return element.allNamed("talk__says").map(node => node.textContent);
    };
    const element = open({ loadWeb: async () => web, loadCases: async () => cases });
    await settle();
    assert.deepEqual(element.allNamed("talk__says").map(node => node.textContent), ["Ana saw it. Bo heard it from Ana. How many sources?", "1 sourceAna"]);
    assert.deepEqual(await ask(element, "Compare two AIs"), ["Spare Hours and Deadline Desk agree. Two sources?", "1 sourceSpare Hours can ask Deadline Desk."]);
    const [question, faces] = await ask(element, "Read a case");
    assert.match(question, /^Which judge gets “.+” right\?$/);
    assert.equal(faces, Object.values(judgeInfo).map(info => info.name.en).join(""));
    const right = element.find("talk__judges").children.filter(node => !node.find("tick").getAttribute("class").includes("wrong")).map(node => node.children[1]);
    assert.deepEqual(right, ["Provenance"]);
    // Without the map or the cases, the page says so.
    const alone = open({ loadWeb: async () => null, loadCases: async () => null });
    for (const name of ["Compare two AIs", "Read a case"]) assert.equal((await ask(alone, name))[1], "No answer right now. Try again in a moment.");
  } finally {
    Object.assign(globalThis, saved);
  }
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

// The source counter, with ways to use it as a visitor would. A counter drawn again with the same `store` is the
// one a visitor comes back to.
function count(store, locale, check) {
  onPage({}, () => {
    const opened = [];
    const counter = sourceCounter(language(locale), store, () => opened.push("box"));
    const { element, tools } = counter;
    const texts = (node, name) => node.allNamed(name).map(item => item.textContent);
    const examples = tools.find("tools__examples");
    const buttons = () => [tools, element].flatMap(part => part.all(node => node.tag === "button")).filter(node => !node.hidden);
    const press = label => buttons().find(node => [node.textContent, node.getAttribute("aria-label")].includes(label)).listeners.get("click")();
    const field = (name, at) => element.allNamed(name)[at];
    check({
      ...counter, opened, press, field, focused: () => document.activeElement,
      offered: () => tools.children.filter(node => node.tag === "button" && !node.hidden).map(node => node.textContent),
      examples: () => examples.children.map(node => (node.getAttribute("aria-pressed") === "true" ? "*" : "") + node.textContent),
      type(name, at, value) {
        const node = field(name, at);
        node.value = value;
        node.listeners.get("input")({ currentTarget: node });
      },
      choose(at, label) {
        const select = field("voice__how", at);
        select.value = select.children.find(option => option.textContent === label).getAttribute("value");
        select.listeners.get("change")();
      },
      chosen: () => element.allNamed("voice__how").map(select => select.children.find(option => option.getAttribute("selected") !== null).textContent),
      remove: at => field("voice__remove", at).listeners.get("click")(),
      // Each claim as the visitor sees it: how many voices, the stamp, and the sources by name.
      seen: () => element.allNamed("claim").map(claim =>
        [...texts(claim, "claim__heard"), ...texts(claim, "claim__result"), ...texts(claim, "source__name")].filter(Boolean).join(" | ")),
      lines: () => element.allNamed("claim__line").map(line => line.children[0]),
      status: () => element.all(node => node.getAttribute("role") === "status")[0].textContent,
    });
  });
}

test("the counter counts the visitor's own voices as they are put in, with no key", () => {
  count({}, "en", ({ element, type, choose, press, seen, status, offered, lines, field, focused, digest }) => {
    assert.deepEqual(seen(), ["3 voices | 1 source | Ana"], "it opens on an example");
    assert.equal(lines().length, 3);
    assert.equal(status(), "3 voices, 1 source.");
    assert.deepEqual([offered(), digest().example], [["Count yours", "Paste messages"], true]);

    press("Count yours");
    assert.deepEqual(seen(), ["? sources"], "blank voices do not count");
    assert.deepEqual(lines().map(line => line.getAttribute("class")), ["is-unknown", "is-unknown"]);
    assert.deepEqual([status(), offered()], ["", ["Start over", "Paste messages"]], "the example is not the visitor's, so there is nothing to undo");
    assert.equal(focused(), field("claim__text", 0));
    type("claim__text", 0, "Dinner is at seven");
    assert.equal(element.find("claim__bubble").getAttribute("data-text"), "Dinner is at seven", "the bubble grows with the text");
    type("voice__name", 0, "Maya");
    type("voice__name", 1, "Omar");
    assert.deepEqual(seen(), ["2 voices | Max 2 sources | Ask Maya | Ask Omar"], "either may have it from the other");
    choose(0, "It's their own plan");
    choose(1, "Heard from Maya");
    assert.deepEqual(seen(), ["2 voices | 1 source | Maya"]);
    press("Add an AI");
    assert.equal(focused(), field("voice__name", 2));
    choose(2, "From elsewhere…");
    assert.equal(focused(), field("voice__where", 2));
    assert.deepEqual(seen(), ["3 voices | Max 2 sources | Maya | Ask Voice 3"]);
    type("voice__where", 2, "the restaurant");
    assert.deepEqual(seen(), ["3 voices | 2 sources | Maya | the restaurant"]);
    // The two sources share the width of the three voices, so the lines end at 1/4 and 3/4 of it.
    assert.deepEqual(lines().map(line => line.getAttribute("d").split(" ").at(-2)), ["25.00", "25.00", "75.00"]);
    assert.deepEqual(digest().claims[0].voices.map(voice => voice.knowsFrom), ["its own plan or work", "Maya", "the restaurant"]);
  });
});

test("each example ends on a count of its own, and one brings back what the visitor had put in", () => {
  count({}, "en", ({ press, type, seen, examples, offered, digest }) => {
    assert.deepEqual(examples(), ["*Library", "Bridge", "Exam", "Two chatbots"]);
    const ends = ["Bridge", "Exam", "Two chatbots"].map(name => {
      press(name);
      return seen()[0];
    });
    assert.deepEqual(ends, [
      "3 voices | 3 sources | Bus driver | City alert | Neighbor", "3 voices | Max 2 sources | Ask Mia | Ask Class bot", "2 voices | 1 source | Old web page",
    ]);
    assert.deepEqual(examples(), ["Library", "Bridge", "Exam", "*Two chatbots"]);
    press("Count yours");
    type("voice__name", 0, "Maya");
    press("Library");
    assert.deepEqual([seen(), digest().example, offered()], [["3 voices | 1 source | Ana"], true, ["Count yours", "Undo", "Paste messages"]]);
    press("Undo");
    assert.deepEqual([seen(), digest().example, examples()], [["1 voice | 1 source | Ask Maya"], false, ["Library", "Bridge", "Exam", "Two chatbots"]]);
  });
});

test("the counter is made of forms with named fields, so software that looks for the chat finds the clerk's box", () => {
  count({}, "en", ({ element, tools, press }) => {
    press("Someone disagrees");
    const claims = element.allNamed("claim");
    assert.deepEqual(claims.map(claim => claim.tag), ["form", "form"]);
    for (const claim of claims) {
      const fields = claim.all(node => ["textarea", "input", "select"].includes(node.tag));
      assert.ok(fields.every(field => field.getAttribute("name")));
      // The conformance check takes a text area for a chat box, unless its form also asks for a name.
      assert.ok(fields.some(field => field.getAttribute("name") === "name"));
      assert.doesNotMatch(claim.find("claim__text").getAttribute("aria-label"), /\b(ask|message|chat|question|prompt|type|say|write|request)\b/i);
    }
    // Nor does a button of the counter read as one that opens a chat.
    for (const button of [element, tools].flatMap(part => part.all(node => node.tag === "button"))) {
      assert.doesNotMatch(button.getAttribute("aria-label") ?? button.textContent, /\b(chat\b|ask|assistant|help|talk|support)/i);
    }
    let kept = 0;
    claims[0].listeners.get("submit")({ preventDefault: () => kept++ });
    assert.equal(kept, 1, "sending a form would reload the page");
  });
});

test("removing a voice keeps what others heard from it, and other answers get their own count", () => {
  count({}, "en", ({ press, remove, type, choose, chosen, seen, status, field, focused }) => {
    remove(0);
    assert.deepEqual(seen(), ["2 voices | 1 source | Ana"], "Bo still heard it from Ana, who is no longer on the list");
    assert.deepEqual(chosen(), ["From elsewhere…", "Heard from Bo"]);
    press("Someone disagrees");
    assert.equal(focused(), field("claim__text", 1));
    type("voice__name", 2, "Cy");
    choose(2, "Saw it firsthand");
    assert.deepEqual(seen(), ["2 voices | 1 source | Ana", "1 voice | 1 source | Cy"]);
    assert.equal(status(), "2 voices, 1 source. 1 voice, 1 source.");
    remove(2);
    assert.deepEqual(seen(), ["2 voices | 1 source | Ana", "? sources"]);
    remove(2);
    assert.deepEqual(seen(), ["2 voices | 1 source | Ana"], "a claim goes with its last voice");
    remove(1);
    remove(0);
    assert.deepEqual(seen(), ["? sources"], "the only claim keeps a blank voice");
    for (let voices = 1; voices < 12; voices++) press("Add a person");
    assert.throws(() => press("Add a person"), "twelve voices are the most one count takes");
  });
});

test("the visitor's entries stay through a language switch, and what the clerk draws can be undone", () => {
  const store = {};
  count(store, "en", ({ press, type }) => {
    press("Count yours");
    type("voice__name", 0, "Maya");
  });
  count(store, "zh", ({ load, press, type, opened, seen, offered, chosen, digest, element }) => {
    assert.ok(!element.getAttribute("class").includes("is-opening"), "only the first example plays in");
    assert.deepEqual(seen(), ["听到 1 次 | 1 个来源 | 问问 Maya"]);
    press("粘贴聊天记录");
    assert.deepEqual(opened, ["box"], "messages go to the box on the home page");
    const reports = { question: "When is the launch?", reports: [
      { source: "Ana", answer: "Monday", basis: "observed" }, { source: "Bo", answer: "Friday", basis: "heard", from: "Dee" },
      { source: "Deadline Desk", answer: "Friday", basis: "read", from: "the calendar" }, { source: "Cy", answer: "Friday", basis: "self", withdrawn: true },
    ] };
    load(claimsFrom(reports, weighEvidence(reports)));
    load(claimsFrom(reports, weighEvidence(reports)));
    assert.deepEqual(seen(), ["听到 1 次 | 1 个来源 | Ana", "听到 2 次 | 2 个来源 | Dee | the calendar"]);
    assert.deepEqual(chosen(), ["亲眼看到的", "来自别处……", "来自别处……"]);
    assert.deepEqual(digest().claims.map(claim => [claim.claim, claim.independentSources]), [["When is the launch? Monday", 1], ["When is the launch? Friday", 2]]);
    assert.deepEqual(offered(), ["重新开始", "撤销", "粘贴聊天记录"]);
    press("撤销");
    press("撤销");
    assert.deepEqual([seen(), offered()], [["听到 1 次 | 1 个来源 | 问问 Maya"], ["重新开始", "粘贴聊天记录"]], "undo brings back the visitor's own voices");
    press("重新开始");
    assert.deepEqual(offered(), ["重新开始", "撤销", "粘贴聊天记录"]);
    type("voice__name", 0, "Omar");
    assert.deepEqual(offered(), ["重新开始", "粘贴聊天记录"], "undo is for right after, not for later");
  });
});
