import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import test from "node:test";
import { TraceBus } from "../runtime/trace.js";
import { clerkPrompts } from "../src/ui/components/clerk-panel.js";
import { callReader, clerkScene } from "../src/ui/components/clerk-scene.js";
import { partners } from "../src/ui/config.js";
import { language } from "../src/ui/i18n.js";

const [DESK, HOURS] = partners.map(site => new URL(site.page).host);

/** The runtime's own trace, with each call that callReader() finds in it. */
function traced(listen) {
  const trace = new TraceBus();
  trace.addEventListener("event", event => listen(event.detail));
  // The runtime names the page as the origin of every call, also of one that a partner site makes.
  const call = (kind, peerOrigin, parent) => trace.start(kind, { parent, origin: "court.example", peerOrigin });
  return { trace, call };
}

test("a call belongs to the site whose own call it is made in", () => {
  const seen = [];
  const read = callReader();
  const { trace, call } = traced(event => {
    const found = read(event);
    if (found) seen.push([found.from, found.to, found.state]);
  });
  const run = trace.start("run");
  const clerk = trace.start("agent", { parent: run });
  const fetched = call("remote_fetch", HOURS, clerk);
  trace.end(fetched);
  const outer = call("remote_call", HOURS, clerk);
  const assistant = trace.start("agent", { parent: outer });
  const thinking = trace.start("model_call", { parent: assistant });
  trace.end(thinking);
  const inner = call("remote_call", DESK, assistant);
  trace.update(inner, { chunk: "…" });
  trace.end(inner);
  trace.end(outer);
  assert.deepEqual(seen, [
    ["", HOURS, "asking"], ["", HOURS, "asking"], [HOURS, DESK, "asking"], [HOURS, DESK, "answered"], ["", HOURS, "answered"],
  ]);
});

test("a call that fails, or that the visitor declines, gives no answer", () => {
  const seen = [];
  const read = callReader();
  const { trace, call } = traced(event => {
    const found = read(event);
    if (found) seen.push([found.from, found.to, found.state]);
  });
  const clerk = trace.start("agent");
  trace.fail(call("remote_fetch", DESK, clerk), new Error("offline"));
  trace.note("consent", { parent: clerk, peerOrigin: HOURS, decision: "declined" });
  assert.deepEqual(seen, [["", DESK, "asking"], ["", DESK, "failed"], ["", HOURS, "failed"]]);
});

/** Enough of an element for the picture. */
class FakeElement {
  constructor(tag) {
    this.tagName = tag;
    this.attributes = {};
    this.children = [];
    this.style = {};
    this.listeners = {};
    this.text = "";
    this.classList = {
      list: () => (this.attributes.class ?? "").split(" ").filter(Boolean),
      contains: name => this.classList.list().includes(name),
      toggle: (name, on = !this.classList.contains(name)) => {
        this.attributes.class = [...this.classList.list().filter(item => item !== name), ...(on ? [name] : [])].join(" ");
      },
    };
    this.dataset = new Proxy({}, {
      get: (_, name) => this.attributes["data-" + name],
      set: (_, name, value) => {
        this.attributes["data-" + name] = String(value);
        return true;
      },
    });
  }

  setAttribute(name, value) { this.attributes[name] = String(value); }
  getAttribute(name) { return this.attributes[name] ?? null; }
  addEventListener(name, listener) { this.listeners[name] = listener; }
  append(...nodes) { this.children.push(...nodes); }
  replaceChildren(...nodes) { this.children = nodes; }
  get hidden() { return "hidden" in this.attributes; }
  set hidden(on) {
    if (on) this.attributes.hidden = "";
    else delete this.attributes.hidden;
  }
  get textContent() { return this.text + this.children.map(child => child.textContent).join(""); }
  set textContent(value) {
    this.text = String(value);
    this.children = [];
  }
  all(css) { return this.children.flatMap(child => [...(child.classList?.contains(css) ? [child] : []), ...(child.all?.(css) ?? [])]); }
}

function withPage(check) {
  const saved = globalThis.document;
  globalThis.document = {
    createElement: tag => new FakeElement(tag),
    createElementNS: (_, tag) => new FakeElement(tag),
    createTextNode: text => ({ textContent: text }),
  };
  try {
    check();
  } finally {
    globalThis.document = saved;
  }
}

function withScene(check) {
  withPage(() => {
    let pressed = 0;
    const scene = clerkScene(partners, () => { pressed += 1; });
    scene.label(language("en"));
    const seen = () => ({
      red: scene.element.all("clerk-scene__who--site").flatMap((site, index) => (site.all("fig--source").length > 0 ? [partners[index].name] : [])),
      signs: scene.element.all("clerk-scene__sign").map(sign => sign.dataset.mark),
      lines: scene.element.all("clerk-scene__line").slice(1).map(line => line.getAttribute("class").replace("clerk-scene__line", "").trim()),
      arrows: scene.element.all("clerk-scene__pass").length,
      stamp: scene.element.all("clerk-scene__stamp")[0].hidden ? null : scene.element.all("clerk-scene__stamp")[0].textContent,
      said: scene.element.all("sr-only")[0].textContent,
    });
    check({ scene, seen, pressed: () => pressed, ...traced(event => scene.read(event)) });
  });
}

test("the picture turns the site an answer came from red, and stamps one source when a site passed it on", () => {
  withScene(({ scene, seen, trace, call }) => {
    const idle = { red: [], signs: ["", ""], lines: ["", ""], arrows: 0, stamp: null, said: "" };
    assert.deepEqual(seen(), idle);
    scene.wait(DESK, true);
    assert.deepEqual(seen().signs, ["ask", ""], "The site the consent card asks about gets a question mark.");
    scene.wait(DESK, false);
    const first = call("remote_call", DESK);
    assert.deepEqual([seen().signs, seen().lines], [["more", ""], ["is-asking", ""]]);
    trace.end(first);
    assert.deepEqual(seen(), { red: ["Deadline Desk"], signs: ["done", ""], lines: ["is-answered", ""], arrows: 0, stamp: null, said: "" });

    const second = call("remote_call", HOURS);
    const nested = call("remote_call", DESK, second);
    assert.equal(seen().arrows, 1);
    trace.end(nested);
    assert.equal(seen().stamp, null, "The stamp waits for the answer to reach the clerk.");
    trace.end(second);
    assert.deepEqual(seen(), {
      red: ["Deadline Desk"], signs: ["done", "done"], lines: ["is-answered", "is-answered"], arrows: 1, stamp: "1 source",
      said: "Spare Hours asked Deadline Desk. 1 source",
    });
    scene.label(language("zh"));
    assert.equal(seen().stamp, "1 个来源", "Another language keeps the state.");
    scene.clear();
    assert.deepEqual(seen(), idle, "A new chat starts over.");
  });
});

test("two sites that answer by themselves get no stamp, and a site that does not answer is no source", () => {
  withScene(({ seen, trace, call }) => {
    trace.end(call("remote_call", DESK));
    trace.end(call("remote_call", HOURS));
    assert.deepEqual([seen().red, seen().stamp], [["Deadline Desk", "Spare Hours"], null]);
  });
  withScene(({ seen, trace, call }) => {
    const outer = call("remote_call", HOURS);
    trace.fail(call("remote_call", DESK, outer), new Error("offline"));
    trace.end(outer);
    assert.deepEqual([seen().red, seen().signs, seen().arrows, seen().stamp], [["Spare Hours"], ["close", "done"], 0, null]);
  });
});

test("the key in the picture is a button that says where the key goes, and shows whether there is one", () => {
  withScene(({ scene, pressed }) => {
    const [key] = scene.element.all("clerk-scene__mark--key");
    assert.equal(key.getAttribute("aria-label"), "Your AI key");
    key.listeners.click();
    assert.equal(pressed(), 1);
    assert.equal(scene.element.dataset.key, "none");
    scene.connect(true);
    assert.equal(scene.element.dataset.key, "set");
  });
});

test("a question over the chat's field sends itself, and its button moves on to the next one", () => {
  withPage(() => {
    const copy = language("en");
    const sent = [];
    const field = { value: "" };
    const bar = { dataset: {} };
    let newChat;
    const parts = {
      "#ns-input": field, ".ns-inputbar": bar, "#ns-send": { click: () => sent.push(field.value) },
      "#ns-newchat": { addEventListener: (_, listener) => { newChat = listener; } },
    };
    const prompts = clerkPrompts({ querySelector: name => parts[name] });
    prompts.label(copy);
    const [ask, replay] = prompts.element.children;
    const words = () => [ask.textContent, replay.textContent];
    assert.deepEqual(words(), ["Ask Deadline Desk", "Replay"]);
    ask.listeners.click();
    assert.deepEqual([sent, words()], [[copy("clerkPromptText.deadline")], ["Then Spare Hours", "Replay"]]);

    bar.dataset.turnActive = "true";
    ask.listeners.click();
    replay.listeners.click();
    assert.equal(sent.length, 1, "While the clerk answers, a press does nothing.");
    bar.dataset.turnActive = "false";
    ask.listeners.click();
    assert.deepEqual([sent.at(-1), words()], [copy("clerkPromptText.spare"), ["Ask Deadline Desk", "Replay"]]);
    ask.listeners.click();
    newChat();
    assert.deepEqual(words(), ["Ask Deadline Desk", "Replay"], "A new chat starts the questions over.");
  });
});

test("every part of the runtime that the clerk's panel moves or restyles is still in the runtime", async () => {
  const read = path => readFile(new URL("../" + path, import.meta.url), "utf8");
  const files = (await readdir(new URL("../runtime/", import.meta.url))).filter(name => name.endsWith(".js"));
  const runtime = (await Promise.all(files.map(name => read("runtime/" + name)))).join("\n");
  const used = new Set((await read("src/ui/components/clerk-panel.js") + await read("src/ui/styles.css")).match(/[#.]ns-[a-z][a-z-]*/g));
  assert.ok(used.size > 20);
  assert.deepEqual([...used].filter(name => !new RegExp(`\\b${name.slice(1)}\\b`).test(runtime)), []);
});
