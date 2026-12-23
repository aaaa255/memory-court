import assert from "node:assert/strict";
import test from "node:test";
import { countSources, MAX_VOICES } from "../src/agent/counter.js";
import { claimsFromTalk } from "../src/agent/talk.js";
import { locales } from "../src/ui/locales/index.js";

// Who says it, and how each of them knows: "own", "< Ana" for hearing it from Ana, "@ page" for a source that is not
// among them, and "?" for not saying.
const knows = ({ how, from, where }) => (how === "voice" ? "< " + from.name : how === "else" ? "@ " + where : how || "?");
const read = text => claimsFromTalk(text).map(claim => [claim.text, ...claim.voices.map(voice => voice.name + " " + knows(voice))]);
const count = ({ voices }) => {
  const { heard, atMost, sources } = countSources(voices, voice => voice.name);
  return [heard, (atMost ? "max " : "") + sources.length];
};

test("a statement without anybody in it is a claim for the visitor to fill in", () => {
  assert.deepEqual(claimsFromTalk(""), []);
  assert.deepEqual(claimsFromTalk(" \n "), []);
  assert.deepEqual(read("The library is closed today"), [["The library is closed today"]]);
  assert.deepEqual(read("图书馆今天闭馆"), [["图书馆今天闭馆"]]);
  for (const text of ["Meeting at 10:15 tomorrow", "Note: the library is closed", "http://example.com", "The store is moving. Everyone says so."]) {
    assert.deepEqual(read(text), [[text]], text);
  }
});

test("one line can name who said it and who told them", () => {
  assert.deepEqual(read("My neighbor told me the old bridge is closed"), [["The old bridge is closed", "My neighbor ?"]]);
  assert.deepEqual(read("I heard from Ana that the library is closed"), [["The library is closed", "Ana ?"]]);
  assert.deepEqual(read("My sister heard from her boss that the office is closing"), [["The office is closing", "My sister @ Her boss"]]);
  assert.deepEqual(read("Ana saw the library is closed. Bo heard it from Ana, and Cy heard it from Bo."), [["The library is closed", "Ana own", "Bo < Ana", "Cy < Bo"]]);
  assert.deepEqual(read("小王告诉我图书馆关门了"), [["图书馆关门了", "小王 ?"]]);
  assert.deepEqual(read("小王看到图书馆闭馆了。小李听小王说的。"), [["图书馆闭馆了", "小王 own", "小李 < 小王"]]);
});

test("a conversation is read as each messenger copies it", () => {
  const expected = [["The pool is closed this week", "Ana Lopez @ The sign", "Cy < Ana Lopez", "Eli @ The city website"]];
  const messages = [["Ana Lopez", "Hey, the pool is closed this week"], ["Bo", "Really?"], ["Ana Lopez", "Yes, I saw the sign on the door"], ["Cy", "Ana told me too"], ["Dee", "ok thanks"], ["Eli", "It's on the city website"]];
  const formats = {
    plain: ([name, text]) => `${name}: ${text}`,
    "WhatsApp on a phone": ([name, text], at) => `[21.12.26, 10:15:3${at}] ${name}: ${text}`,
    "WhatsApp's export": ([name, text], at) => `12/21/26, 10:1${at} AM - ${name}: ${text}`,
    Telegram: ([name, text], at) => `${name}, [21.12.2026 10:1${at}]\n${text}\n`,
    Slack: ([name, text], at) => `${name}  10:1${at} AM\n${text}`,
    Discord: ([name, text], at) => `${name} — Today at 10:1${at} AM\n${text}`,
    WeChat: ([name, text], at) => `${name} 2026/12/21 10:15:2${at}\n${text}`,
  };
  for (const [format, line] of Object.entries(formats)) assert.deepEqual(read(messages.map(line).join("\n")), expected, format);
});

test("nobody's way of knowing is guessed", () => {
  assert.deepEqual(read("Bo: Everyone says the shop is closing\nCy: I heard it's closing"), [["The shop is closing", "Bo ?", "Cy ?"]]);
  assert.deepEqual(read("Mia: The exam moved to Friday\nLeo: Mia says it's on Friday"), [["The exam moved to Friday", "Mia ?", "Leo < Mia"]]);
});

test("a link, a page and people who are not in the conversation are sources of their own", () => {
  assert.deepEqual(read("Ana: New rules start in May https://www.example.com/tax/new\nBo: https://example.com/tax says May"),
    [["New rules start in May", "Ana @ example.com", "Bo @ example.com"]]);
  assert.deepEqual(read("妈妈：姥姥周二看病\n爸爸：你妈说周二\n姐姐：医院打电话来说是周三"), [["姥姥周二看病", "妈妈 ?", "爸爸 < 妈妈", "姐姐 @ 医院"]]);
  assert.deepEqual(count(claimsFromTalk("Reuters: Oil is up 3%\nBBC: Oil is up 3%, according to Reuters\nMy uncle: I read it on the BBC website")[0]), [3, "max 2"]);
});

test("whoever says the opposite gets a claim of their own, with everybody who repeats them", () => {
  assert.deepEqual(read("Ana: The concert is cancelled\nBo: No, it's not cancelled, I'm at the venue\nCy: Bo says it's on\nDee: Ana told me it's cancelled"), [
    ["The concert is cancelled", "Ana ?", "Dee < Ana"], ["It's not cancelled", "Bo own", "Cy < Bo"],
  ]);
});

test("AIs and records are told from people by their names", () => {
  const kinds = text => claimsFromTalk(text)[0].voices.map(voice => voice.kind);
  assert.deepEqual(kinds("My AI: It's closed\nChatGPT: Closed\nClass bot: Closed today\nCity alert: The bridge is closed\nAidan: It's closed\nTalbot: It's closed"), ["ai", "ai", "ai", "record", "person", "person"]);
  assert.deepEqual(kinds("我的AI：闭馆了\n班级助手：今天不开\n市政通知：老桥封了\n小王：封了"), ["ai", "ai", "record", "person"]);
});

test("each example ends on another kind of count, in every language", () => {
  const expected = { library: [3, "1"], bridge: [3, "3"], exam: [3, "max 2"], robots: [2, "1"] };
  for (const [language, texts] of Object.entries(locales)) {
    for (const [id, sum] of Object.entries(expected)) assert.deepEqual(claimsFromTalk(texts["exampleTalk." + id]).map(count), [sum], `${language}: ${id}`);
  }
});

test("a very long paste is read in a moment, and no claim holds more voices than the counter does", () => {
  const start = performance.now();
  const crowd = Array.from({ length: 400 }, (_, at) => `Voice${String.fromCharCode(97 + at % 26)}${at}: the shop is closing, Voicea0 told me so`).join("\n");
  assert.equal(claimsFromTalk(crowd)[0].voices.length, MAX_VOICES);
  for (const text of ["x".repeat(50000), "Ana: " + "the ".repeat(12000), "a ".repeat(20000) + ":", "听".repeat(20000), "I heard ".repeat(6000), "Ana: a b c ".repeat(4000), "\n".repeat(30000), "says ".repeat(9000)]) claimsFromTalk(text);
  assert.ok(performance.now() - start < 3000, "took " + Math.round(performance.now() - start) + " ms");
});
