import assert from "node:assert/strict";
import test from "node:test";
import release from "../cases/release-fork/case.json" with { type: "json" };
import { load } from "../src/engine/index.js";
import { castOf, evidenceGraph } from "../src/ui/components/evidence-graph.js";
import { buildReplay, evidenceLinks } from "../src/ui/model.js";

// Just enough of an SVG element for evidenceGraph: attributes, classes, children and a style object.
function element(tag) {
  const attributes = new Map();
  const classes = () => new Set((attributes.get("class") ?? "").split(/\s+/).filter(Boolean));
  const write = set => attributes.set("class", [...set].join(" "));
  const node = {
    tag,
    children: [],
    style: { setProperty() {} },
    setAttribute: (name, value) => attributes.set(name, String(value)),
    getAttribute: name => attributes.get(name) ?? null,
    append: (...nodes) => node.children.push(...nodes),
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

// Draws a case and hands back ways to look at it: the arcs shown now as [from, to] steps, and the steps drawn in red.
function drawn(caseData, check) {
  globalThis.document = { createElementNS: (namespace, tag) => element(tag) };
  try {
    const graph = evidenceGraph(caseData);
    const steps = caseData.exhibits.map((_, step) => step);
    const at = position => steps.find(step => Math.abs(graph.x(step) - position) <= .5);
    const arcs = name => graph.svg.children.filter(node => node.tag === "path" && node.classList.contains(name)).map(node => {
      const [from, , , , to] = node.getAttribute("d").match(/-?[\d.]+/g).map(Number);
      return [at(from), at(to)];
    });
    // show() gives each figure its classes.
    const nodes = () => graph.svg.children.filter(node => node.classList.contains("graph-node"));
    check({
      ...graph, shown: () => arcs("is-shown"), broken: () => arcs("is-broken"),
      sources: () => steps.filter(step => nodes()[step].children[0].classList.contains("fig--source")),
      marked: name => steps.filter(step => nodes()[step].classList.contains(name)),
    });
  } finally {
    delete globalThis.document;
  }
}

test("the graph never shows an arc into a later record, nor an arc the court has stopped using", () => {
  drawn(rerunCase(), ({ show, shown }) => {
    show(5);
    assert.ok(shown().some(([from, to]) => from === 5 && to === 0));
    assert.ok(shown().every(([, to]) => to <= 5));
    show(10);
    assert.ok(shown().some(([from, to]) => from === 5 && to === 10));
    assert.ok(!shown().some(([from, to]) => from === 5 && to === 0));
  });
});

test("a source is red until it is taken back, and the arcs that led to it break with it", () => {
  drawn(load(release).case, ({ show, shown, broken, sources, marked, cite, peak }) => {
    show(5);
    assert.deepEqual([sources(), broken()], [[0, 1, 2], []], "two records and an eyewitness, and what only repeats them");
    assert.deepEqual(shown(), [[3, 0], [4, 3], [5, 0]]);
    assert.deepEqual([marked("is-now"), marked("is-future")], [[5], [6, 7, 8, 9]]);
    show(6);
    assert.deepEqual([sources(), marked("is-retracted"), marked("is-inactive")], [[1, 2], [0], [3, 4, 5]]);
    assert.deepEqual(broken(), [[3, 0], [4, 3], [5, 0]], "the retraction's own arc stays whole");
    assert.equal(peak, 5, "the rumor is at its largest right before the record is withdrawn");
    cite([1, 2]);
    assert.deepEqual(marked("is-cited"), [1, 2]);
  });
});

test("everybody in a case is drawn as what they are, and nobody shares a look with another of their kind", () => {
  const { actors, exhibits } = load(release).case;
  const cast = castOf({ actors, exhibits });
  assert.deepEqual([...cast].map(([id, { kind }]) => [id, kind]),
    [["ci", "record"], ["docs-bot", "record"], ["rin", "person"], ["max", "person"], ["kai", "person"], ["lee", "person"]]);
  const seen = [...cast.values()].map(({ kind, look }) => kind + look);
  assert.equal(new Set(seen).size, seen.length);
});
