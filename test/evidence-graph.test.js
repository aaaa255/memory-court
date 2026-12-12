import assert from "node:assert/strict";
import test from "node:test";
import release from "../cases/release-fork/case.json" with { type: "json" };
import { load } from "../src/engine/index.js";
import { evidenceGraph } from "../src/ui/components/evidence-graph.js";
import { splitCard } from "../src/ui/components/split-card.js";
import { buildReplay, evidenceLinks } from "../src/ui/model.js";

// Just enough of an SVG element for evidenceGraph: attributes, classes, children, a style object, and animate(),
// which records each animation's timing.
function element(tag) {
  const attributes = new Map();
  const classes = () => new Set((attributes.get("class") ?? "").split(/\s+/).filter(Boolean));
  const write = set => attributes.set("class", [...set].join(" "));
  const node = {
    tag,
    children: [],
    timings: [],
    style: { setProperty() {} },
    animate: (keyframes, timing) => {
      node.timings.push(timing);
      return { finished: new Promise(() => {}), cancel() {} };
    },
    remove() {},
    setAttribute: (name, value) => attributes.set(name, String(value)),
    getAttribute: name => attributes.get(name) ?? null,
    append: (...nodes) => node.children.push(...nodes),
    insertBefore: child => node.children.push(child),
    classList: {
      add: name => write(classes().add(name)),
      remove: name => { const set = classes(); set.delete(name); write(set); },
      contains: name => classes().has(name),
      toggle(name, force) {
        const set = classes();
        const on = force ?? !set.has(name);
        if (on) set.add(name); else set.delete(name);
        write(set);
        return on;
      },
    },
  };
  return node;
}

// The release case, plus a second record from the CI source that Kai cited. Once CI withdraws the first record,
// Kai's report rests on the new one.
function rerunCase() {
  const input = structuredClone(release);
  input.exhibits.push({ ...structuredClone(input.exhibits[0]), id: "e11" });
  const { case: caseData, errors } = load(input);
  assert.deepEqual(errors, []);
  return caseData;
}

test("each step's arcs join a report to the record its source has at that step", () => {
  const model = buildReplay(rerunCase());
  const kai = step => evidenceLinks(model, step).filter(link => link.from === 5).map(link => link.to);
  assert.deepEqual(kai(5), [0]);
  assert.deepEqual(kai(10), [10]);
  assert.ok(evidenceLinks(model, 5).every(link => link.to <= 5));
});

test("the graph never shows an arc into a later record, nor an arc the court has stopped using", () => {
  globalThis.document = { createElementNS: (namespace, tag) => element(tag) };
  try {
    const graph = evidenceGraph(rerunCase());
    const index = position => [...Array(11).keys()].find(step => Math.abs(graph.x(step) - position) < 0.01);
    const shown = () => graph.svg.children
      .filter(node => node.tag === "path" && node.classList.contains("is-shown"))
      .map(node => {
        const [from, , , , to] = node.getAttribute("d").match(/-?[\d.]+/g).map(Number);
        return [index(from), index(to)];
      });
    graph.show(5);
    assert.ok(shown().some(([from, to]) => from === 5 && to === 0));
    assert.ok(shown().every(([, to]) => to <= 5));
    graph.show(10);
    assert.ok(shown().some(([from, to]) => from === 5 && to === 10));
    assert.ok(!shown().some(([from, to]) => from === 5 && to === 0));
  } finally {
    delete globalThis.document;
  }
});

// Reads which dots a path joins from its d attribute.
function ends(graph, path, count) {
  const index = position => [...Array(count).keys()].find(step => Math.abs(graph.x(step) - position) < 0.01);
  const [from, , , , to] = path.getAttribute("d").match(/-?[\d.]+/g).map(Number);
  return index(from) + ">" + index(to);
}

test("the traced light runs back along every report that rests on the withdrawn CI run, and all of it arrives together", () => {
  globalThis.document = { createElementNS: (namespace, tag) => element(tag) };
  try {
    const { case: caseData } = load(release);
    const graph = evidenceGraph(caseData);
    const count = caseData.exhibits.length;
    graph.show(5);
    assert.equal(graph.trace(true), 0, "nothing is withdrawn before the CI retraction");

    graph.show(6);
    assert.equal(graph.trace(false), 0, "without motion the arcs are only picked out");
    const traced = graph.svg.children.filter(node => node.classList.contains("is-traced")).map(node => ends(graph, node, count));
    // Rin repeated the CI run, Max repeated Rin, and Kai cited the run's source.
    assert.deepEqual(traced.sort(), ["3>0", "4>3", "5>0"]);

    const total = graph.trace(true);
    const lights = new Map(graph.svg.children.filter(node => node.classList.contains("graph-trace"))
      .map(node => [ends(graph, node, count), node.timings[0]]));
    assert.deepEqual([...lights.keys()].sort(), ["3>0", "4>3", "5>0"]);
    const { duration } = lights.get("4>3");
    assert.equal(lights.get("4>3").delay, 0, "the longest chain starts first");
    assert.equal(lights.get("3>0").delay, duration, "Rin's arc lights after Max's");
    assert.equal(lights.get("5>0").delay, duration, "Kai's arc waits, so every light reaches the source at once");
    assert.equal(total, 2 * duration);
  } finally {
    delete globalThis.document;
  }
});

test("the cover skips a case with no exhibits", () => {
  assert.equal(splitCard({ exhibits: [] }, "en", key => key), null);
});

test("the cover waits for a long light to reach the source before the stamps land and the loop restarts", () => {
  const input = structuredClone(release);
  const [ci] = input.exhibits;
  const rin = input.exhibits.find(exhibit => exhibit.id === "e4");
  const retraction = input.exhibits.find(exhibit => exhibit.type === "retraction");
  // Nine reports, each repeating the one before, all resting on the CI run that is then withdrawn.
  const chain = Array.from({ length: 9 }, (_, index) => ({
    ...structuredClone(rin), id: "x" + index, basis: { type: "heard", from: index ? "x" + (index - 1) : ci.id },
  }));
  Object.assign(input, { exhibits: [ci, ...chain, retraction], checkpoints: [], variants: [] });
  const { case: deep, errors } = load(input);
  assert.deepEqual(errors, []);

  const saved = { setTimeout: globalThis.setTimeout, clearTimeout: globalThis.clearTimeout };
  let now = 0;
  let next = 0;
  const jobs = new Map();
  globalThis.setTimeout = (callback, ms) => {
    jobs.set(++next, { at: now + ms, callback });
    return next;
  };
  globalThis.clearTimeout = id => jobs.delete(id);
  globalThis.document = { createElement: element, createElementNS: (namespace, tag) => element(tag), createTextNode: String };
  globalThis.window = { matchMedia: () => ({ matches: false }) };
  try {
    const card = splitCard(deep, "en", key => key);
    const pending = () => [...jobs.entries()].sort((a, b) => a[1].at - b[1].at);
    const runFirst = () => {
      const [id, job] = pending()[0];
      jobs.delete(id);
      now = job.at;
      job.callback();
    };
    // The preview starts on the first report; ten more steps reach the retraction, where the light starts.
    for (let step = 1; step < deep.exhibits.length; step++) runFirst();
    const [[, landing], [, restart]] = pending();
    assert.equal(pending().length, 2);
    assert.ok(landing.at - now > 5600, "this light runs longer than the hold used to last");
    assert.ok(restart.at > landing.at, "the loop restarts only after the stamps have landed");
    runFirst();
    assert.equal(pending().length, 1, "landing the stamps leaves the restart in place");
    card.dispose();
    assert.equal(jobs.size, 0);
  } finally {
    Object.assign(globalThis, saved);
    delete globalThis.document;
    delete globalThis.window;
  }
});
