import { claimsFromTalk } from "../../agent/talk.js";
import { countSources, isSource } from "../../agent/counter.js";
import { nameKey } from "../../agent/weigh.js";
import { button, h, shape } from "../dom.js";
import { figure, sourceKind } from "./figures.js";
import { icon } from "./icons.js";

/* The box on the home page takes what the visitor heard: one line, or a whole conversation. Whoever speaks in it sits
   down behind it, as at a bench, with a name plate and a line to whom they heard it from, and a stamp counts the
   sources as they type. An empty box has a crowd of its own, all of whom repeat one of them. */

const EXAMPLES = { library: "book", bridge: "bridge", exam: "exam", robots: "robots" };

// The crowd behind an empty box. The one in the middle is the source.
const CROWD = [["person", 1], ["ai", 0], ["person", 2], ["person", 4], ["person", 0], ["ai", 1], ["person", 5], ["ai", 2], ["person", 3]]
  .map(([kind, look], index) => ({ key: "crowd " + index, kind, look, name: "", role: index === 4 ? "source" : "heard", from: index === 4 ? null : "crowd 4" }));

// Everybody in a claim, in the order they speak, and next to the first who names it any source that is not among them.
function seats({ voices }, side) {
  const looks = { person: 0, ai: 0, record: 0 };
  const key = name => side + " " + nameKey(name);
  const people = voices.map(voice => ({
    key: key(voice.name), kind: voice.kind, look: looks[voice.kind]++, name: voice.name, role: isSource(voice) ? "source" : "heard", unsure: !voice.how,
    from: voice.how === "voice" ? key(voice.from.name) : voice.how === "else" ? key(voice.where) : null,
  }));
  for (const { name, voice, voices: told } of countSources(voices, item => item.name).sources) {
    if (voice) continue;
    const first = people.findIndex(person => person.key === key(told[0].name));
    people.splice(first + 1, 0, { key: key(name), kind: sourceKind(name), look: 0, name, role: "source", from: null });
  }
  return people;
}

// A name plate has little room, so "The city website" stands there as "City website".
const plateName = name => name.replace(/^(?:the|an?)\s+(\S)/iu, (_, first) => first.toUpperCase());

// Puts `items` in `parent` only when they are not there yet, so that nothing on the page moves without a reason.
function place(parent, items) {
  if (items.length !== parent.children.length || items.some((item, at) => item !== parent.children[at])) parent.replaceChildren(...items);
}

/**
 * `store.text` keeps what the visitor put in while they look at another page. `count(claims)` opens the counter with
 * what the box has read, and `found()` runs when the count changes. `source()` is where the source sits on the page.
 */
export function hearBox(copy, store, { motion, count, found }) {
  const seated = new Map(); // each seat by its key
  const apart = h("span", { class: "seat seat--apart" }, "≠");
  const row = h("div", { class: "hear__row" });
  const lines = shape("svg", { preserveAspectRatio: "none", class: "hear__lines", focusable: "false" });
  const crowd = h("div", { class: "hear__crowd", "aria-hidden": "true" }, lines, row);
  const result = h("p", { class: "hear__result", role: "status" });
  // The name keeps software that looks for the page's chat from taking this box for it: that one is the clerk's.
  const text = h("textarea", {
    class: "hear__text", name: "search", rows: 1, maxlength: 20000, autocomplete: "off", spellcheck: "false",
    placeholder: copy("hearPrompt"), "aria-label": copy("hearPrompt"),
    on: {
      input: () => put(text.value, null),
      // Enter counts, as in a search box. Shift and Enter begins a new line.
      keydown(event) {
        if (event.key !== "Enter" || event.shiftKey || event.isComposing) return;
        event.preventDefault();
        count(claims);
      },
    },
  });
  const field = h("div", { class: "hear__field" }, text);
  const clear = button(icon("close"), () => {
    put("", null);
    text.focus();
  }, { class: "hear__clear", "aria-label": copy("hearClear"), title: copy("hearClear") });
  const goes = h("span", {});
  const form = h("form", { class: "hear__bench", on: { submit(event) { event.preventDefault(); count(claims); } } },
    field, clear, result, h("button", { class: "tool tool--main hear__go" }, goes, icon("arrow")));
  const picks = Object.entries(EXAMPLES).map(([id, sign]) => ({
    id, element: button([icon(sign), h("span", {}, copy("exampleName." + id))], () => put(copy("exampleTalk." + id), id), { class: "tool" }),
  }));
  const element = h("section", { class: "hear", "aria-label": copy("counter") }, crowd, form,
    h("div", { class: "tools", role: "group", "aria-label": copy("examples") }, picks.map(pick => pick.element)));

  let claims = [];
  let drawn = "";
  let summed = "";
  let middle = null; // the source's seat

  function put(value, example) {
    Object.assign(store, { text: value, example });
    if (text.value !== value) text.value = value;
    show();
  }

  function seat({ key, kind, look, name, role, unsure }, at) {
    if (!seated.has(key)) {
      const one = h("span", { class: "seat__one" });
      const plate = h("span", { class: "seat__plate" });
      const item = h("span", { class: "seat" + (motion ? " is-new" : ""), style: "--i: " + at, on: { animationend: event => event.target === item && item.classList.remove("is-new") } }, one, plate);
      seated.set(key, { item, one, plate, looks: "" });
    }
    const { item, one, plate, looks } = seated.get(key);
    const next = [kind, look, role, unsure].join();
    if (looks !== next) one.replaceChildren(figure(kind, { look, role, name }), ...(unsure ? [h("span", { class: "seat__badge" }, icon("ask"))] : []));
    seated.get(key).looks = next;
    plate.textContent = plateName(name);
    plate.hidden = !name;
    plate.classList.toggle("is-source", role === "source");
    return item;
  }

  function show() {
    claims = claimsFromTalk(store.text);
    const read = claims.filter(claim => claim.voices.length > 0);
    const groups = read.length > 0 ? read.map(seats) : [CROWD];
    // Two sides of a matter sit apart, with a gap as wide as one of them.
    const at = new Map();
    let width = 0;
    for (const [side, people] of groups.entries()) {
      if (side > 0) width++;
      for (const { key } of people) at.set(key, width++);
    }
    for (const key of seated.keys()) if (!at.has(key)) seated.delete(key);
    place(row, groups.flatMap((people, side) => [...(side > 0 ? [apart] : []), ...people.map(person => seat(person, at.get(person.key)))]));
    crowd.setAttribute("style", "--seats: " + width);
    const everybody = groups.flat();
    middle = seated.get((everybody.find(person => person.role === "source") ?? everybody.find(person => person.from) ?? everybody[0]).key).item;

    const told = everybody.filter(person => at.has(person.from)).map(person => [at.get(person.key), at.get(person.from)]);
    if (drawn !== width + ":" + told.join(";")) {
      lines.setAttribute("viewBox", `0 0 ${width} 100`);
      lines.replaceChildren(...told.map(([one, other]) => {
        const high = (100 - Math.min(100, 34 + 17 * Math.abs(one - other)) * 1.3).toFixed(1);
        return shape("path", { d: `M${one + .5} 100C${one + .5} ${high} ${other + .5} ${high} ${other + .5} 100`, style: "--i: " + one });
      }));
      drawn = width + ":" + told.join(";");
    }

    const sums = read.map(claim => countSources(claim.voices, voice => voice.name));
    const sum = JSON.stringify(sums.map(({ heard, atMost, sources }) => [heard, atMost, sources.length]));
    if (summed !== sum) {
      result.replaceChildren(...sums.flatMap(({ heard, atMost, sources }, side) => [
        ...(side > 0 ? [" ", h("span", { class: "hear__apart", "aria-hidden": "true" }, "≠"), " "] : []),
        h("span", { class: "hear__sum" }, copy(heard === 1 ? "oneVoice" : "voices", { count: heard }), " ", icon("arrow"), " ",
          h("strong", { class: "decision decision--" + (sources.length < heard ? "hold" : "go") },
            copy(atMost ? "counterAtMost" : sources.length === 1 ? "oneSource" : "sources", { count: sources.length }))),
      ]));
      if (summed && sums.length > 0) found();
      summed = sum;
    }
    element.setAttribute("data-state", read.length > 0 ? "read" : store.text.trim() ? "said" : "empty");
    // styles.css sizes the field by this text, since a textarea does not grow by itself.
    field.setAttribute("data-text", store.text || copy("hearPrompt"));
    goes.textContent = copy(read.length > 0 ? "hearMore" : "hearGo");
    clear.hidden = !store.text;
    for (const pick of picks) pick.element.setAttribute("aria-pressed", String(store.example === pick.id));
  }

  // Everybody's eyes follow the pointer, and go down to the text while the visitor types.
  function look(x, y) {
    for (const { one } of seated.values()) {
      const box = one.getBoundingClientRect();
      const [dx, dy] = [x - box.left - box.width / 2, y - box.top - box.width * .45];
      const pull = 2.4 / Math.max(12, Math.hypot(dx, dy));
      one.style.setProperty("--look-x", (dx * pull).toFixed(2) + "px");
      one.style.setProperty("--look-y", (dy * pull).toFixed(2) + "px");
    }
  }
  const listening = new AbortController();
  let waiting = 0;
  const later = run => {
    cancelAnimationFrame(waiting);
    waiting = requestAnimationFrame(run);
  };
  if (motion) {
    window.addEventListener("pointermove", event => {
      if (event.pointerType !== "touch") later(() => look(event.clientX, event.clientY));
    }, { passive: true, signal: listening.signal });
    text.addEventListener("input", () => later(() => {
      const box = text.getBoundingClientRect();
      look(box.left + box.width / 2, box.bottom);
    }));
  }

  // In another language, an example is told in that language too.
  put(store.example ? copy("exampleTalk." + store.example) : store.text ?? "", store.example ?? null);
  return {
    element, text,
    source: () => middle.getBoundingClientRect(),
    stop() {
      cancelAnimationFrame(waiting);
      listening.abort();
    },
  };
}
