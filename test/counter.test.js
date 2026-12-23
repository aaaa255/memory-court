import assert from "node:assert/strict";
import test from "node:test";
import { claimDigest, claimsFrom, countSources, isEmpty, newVoice } from "../src/agent/counter.js";
import { BASES, weighEvidence } from "../src/agent/weigh.js";

const nameOf = voice => voice.name || "Voice";
// Voices written as [name, how it knows]: another name on the list, "own", "self", "", or "@" and a place that is not.
function voices(...rows) {
  const list = rows.map(([name]) => newVoice("person", name));
  rows.forEach(([, how], index) => {
    const from = list.find(voice => voice.name === how);
    Object.assign(list[index], from ? { how: "voice", from } : how.startsWith("@") ? { how: "else", where: how.slice(1) } : { how });
  });
  return list;
}
const count = (...rows) => {
  const { atMost, sources } = countSources(voices(...rows), nameOf);
  return [sources.map(source => source.name + (source.known ? "" : "?")).join(), atMost];
};

test("the counter leads every voice back to its source", () => {
  assert.deepEqual(count(["Ana", "own"], ["Bo", "Ana"], ["Cy", "Bo"]), ["Ana", false]);
  assert.deepEqual(count(["Cy", "Bo"], ["Bo", "Ana"], ["Ana", "own"]), ["Ana", false], "in any order");
  assert.deepEqual(count(["Ana", "own"], ["Bo", "self"], ["Cy", "own"]), ["Ana,Bo,Cy", false]);
  assert.deepEqual(count(["Ana", "@The city site"], ["Bo", "@the city site "], ["Cy", "@City site"]), ["The city site", false], "one place, however it is written");
  assert.deepEqual(count(["Ana", "own"], ["ana", "own"]), ["Ana", false], "one name is one source");
  assert.deepEqual(count(["Ana", "own"], ["Ana", "Ana"]), ["Ana", false], "also when one of the two heard it from the other");
  assert.deepEqual(count(["Ana", "own"], ["Bo", "@Ana"]), ["Ana", false], "a place that is on the list after all");
  assert.deepEqual(count(["Ana", "@ana"]), ["Ana?", false], "nobody hears a thing from themselves");
});

test("a voice that has not said how it knows may repeat another, so the count is only the most there can be", () => {
  assert.deepEqual(count(["Ana", "own"], ["Bo", ""]), ["Ana,Bo?", true]);
  assert.deepEqual(count(["Ana", ""], ["Bo", "Ana"]), ["Ana?", false], "one is one, whoever it is");
  assert.deepEqual(count(["Ana", "own"], ["Bo", "@"]), ["Ana,Bo?", true], "from elsewhere, without saying where");
  // Two who name each other name no source between them.
  const [name] = count(["Ana", "Bo"], ["Bo", "Ana"]);
  assert.match(name, /^(Ana|Bo)\?$/);
  assert.deepEqual(countSources([newVoice(), newVoice()], nameOf), { heard: 0, atMost: false, sources: [] });
  assert.equal(isEmpty({ text: " ", voices: [newVoice()] }), true);
  assert.equal(isEmpty({ text: "", voices: voices(["Ana", ""]) }), false);
});

test("the clerk reads the claim as the counter shows it", () => {
  const list = [...voices(["Ana", "own"], ["Bo", "Ana"], ["Cy", ""], ["Dee", "@the news"]), newVoice("ai")];
  assert.deepEqual(claimDigest({ text: "It moved", voices: list }, nameOf), {
    claim: "It moved",
    voices: [
      { who: "Ana", kind: "person", knowsFrom: "firsthand" }, { who: "Bo", kind: "person", knowsFrom: "Ana" },
      { who: "Cy", kind: "person", knowsFrom: "not said" }, { who: "Dee", kind: "person", knowsFrom: "the news" },
    ],
    independentSourcesAtMost: 3,
    sources: ["Ana", "Cy (how they know is not said)", "the news"],
  });
});

test("what the clerk weighs is drawn with the same count, whatever the reports", () => {
  // A small generator with a fixed seed, so that a failure can be run again.
  let seed = 7;
  const pick = list => list[(seed = (seed * 48271) % 2147483647) % list.length];
  const names = ["Ana", "Bo", "the calendar", "Deadline Desk", "ana ", "Dee"];
  let drawn = 0;
  for (let round = 0; round < 4000; round++) {
    const reports = Array.from({ length: 1 + round % 7 }, () => {
      const basis = pick(BASES);
      const from = basis === "heard" || basis === "read" || pick([true, false, false]) ? { from: pick(names) } : {};
      return { source: pick(names), answer: pick(["Monday", "Friday"]), basis, ...from };
    });
    const input = { question: "When?", reports };
    const weighed = weighEvidence(input);
    if (!weighed.ok) continue;
    drawn++;
    const claims = claimsFrom(input, weighed);
    assert.deepEqual(claims.map(claim => [claim.text, countSources(claim.voices, nameOf).sources.length]),
      weighed.answers.map(answer => ["When? " + answer.answer, answer.independentSources]), JSON.stringify(reports));
  }
  assert.ok(drawn > 1500, "most of the reports are accepted");
});

test("the clerk's reports keep their kinds, and what was taken back is left out", () => {
  const input = { question: "When?", reports: [
    { source: "The calendar", answer: "Friday", basis: "record" }, { source: "deadline desk", answer: "Friday", basis: "read", from: "calendar" },
    { source: "Ana", answer: "Friday", basis: "observed", withdrawn: true }, { source: "Bo", answer: "Friday", basis: "heard", from: "Ana" },
    { source: "Cy", answer: "Monday", basis: "unstated", withdrawn: true }, { source: "The group's bot", answer: "Friday", basis: "self", ai: true },
    { source: "Dee", answer: "Friday", basis: "self" }, { source: "Another bot", answer: "Friday", basis: "unstated", ai: true },
  ] };
  const claims = claimsFrom(input, weighEvidence(input));
  assert.deepEqual(claims.map(claim => claim.text), ["When? Friday"]);
  assert.deepEqual(claims[0].voices.map(({ kind, name, how }) => [kind, name, how]), [
    ["record", "The calendar", "own"], ["ai", "deadline desk", "voice"], ["ai", "The group's bot", "own"], ["person", "Dee", "self"], ["ai", "Another bot", ""],
  ]);
  assert.equal(claims[0].voices[1].from, claims[0].voices[0]);
});
