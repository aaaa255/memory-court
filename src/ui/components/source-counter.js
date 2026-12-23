import { MAX_VOICES, claimDigest, countSources, isEmpty, isSource, newVoice } from "../../agent/counter.js";
import { button, h, shape } from "../dom.js";
import { figure, sourceKind } from "./figures.js";
import { icon } from "./icons.js";

/* The source counter, which needs no key. The visitor lists who told them something and how each one knows, and a
   line leads every voice back to its source. When someone says something else, that gets its own voices and its own
   count. It opens on an example, and a row of others waits under it. src/agent/counter.js describes the claims and
   counts them. */

const say = (kind, name, how = "", from = null) => newVoice(kind, name, how, from);

// Each example ends on another kind of count: an echo, sources of their own, voices that have not said how they know,
// and two AIs that read one page.
const EXAMPLES = {
  library(copy) {
    const saw = say("person", copy("exampleAna"), "own");
    const heard = say("person", copy("exampleBo"), "voice", saw);
    return [saw, heard, say("ai", copy("exampleAssistant"), "voice", heard)];
  },
  bridge: copy => [say("person", copy("exampleDriver"), "own"), say("record", copy("exampleAlert"), "own"), say("person", copy("exampleNeighbor"), "own")],
  exam(copy) {
    const unsure = say("person", copy("exampleMia"));
    return [unsure, say("person", copy("exampleLeo"), "voice", unsure), say("ai", copy("exampleBot"))];
  },
  robots: copy => ["exampleChatbotA", "exampleChatbotB"].map(name =>
    Object.assign(say("ai", copy(name), "else"), { where: copy("examplePage") })),
};
const EXAMPLE_ICONS = { library: "book", bridge: "bridge", exam: "exam", robots: "robots" };

const example = (copy, id) => [{ text: copy("exampleClaim." + id), voices: EXAMPLES[id](copy) }];

// The texts set a name off with spaces. Between two Chinese words there is none.
const fit = text => text.replace(/(\p{Script=Han}) (?=\p{Script=Han})/gu, "$1");

// How a voice of each kind can know for itself.
const OWN = { person: ["own", "self"], ai: ["own"], record: ["own"] };
const HOW_ICON = { "": "ask", own: "eye", self: "calendar", voice: "ear", else: "globe" };

// The people of one claim look different from each other, as far as the figures go, and so do its AIs. Each voice
// keeps its look, also when it is drawn again as a source.
const looks = new WeakMap();
function lookOf(voice, voices) {
  if (!looks.has(voice)) {
    const taken = voices.filter(other => other.kind === voice.kind && looks.has(other)).map(other => looks.get(other));
    let look = 0;
    while (taken.includes(look)) look++;
    looks.set(voice, look);
  }
  return looks.get(voice);
}

// Filling a field again would move the cursor of a visitor who is typing in it.
function write(field, text) {
  if (field.value !== text) field.value = text;
}

// The narrowest a voice can be when all of them stand in one row, in px. With less room they form a list instead.
const ROOM = 98;

/** One claim: what is said, who says it, and the lines that lead each voice to its source. */
function claimBlock(claim, { copy, changed, drop, another }) {
  const nameOf = voice => voice.name.trim() || copy("counterVoice", { number: claim.voices.indexOf(voice) + 1 });
  const items = new Map(); // each voice's place
  const lines = new Map(); // each voice's line
  let shown = new Map(); // each source's place, by the voice that is the source or was the first to name it
  let result = "";
  let list = false; // whether the voices stand under each other, for want of room

  const text = h("textarea", {
    class: "claim__text", name: "claim", rows: 1, maxlength: 300, placeholder: copy("counterClaim"), "aria-label": copy("counterClaim"),
    on: {
      input() { claim.text = text.value; edit(); },
      // A claim is one paragraph, so Enter goes on to who said it.
      keydown(event) {
        if (event.key !== "Enter" || event.isComposing) return;
        event.preventDefault();
        items.get(claim.voices[0]).name.focus();
      },
    },
  }, claim.text);
  const bubble = h("div", { class: "claim__bubble" }, text);
  const voiceList = h("ul", { class: "claim__voices", "aria-label": copy("counterVoices") });
  const lineBox = h("div", { class: "claim__lines", "aria-hidden": "true" });
  const sourceList = h("ul", { class: "claim__sources", "aria-label": copy("counterSources") });
  const faces = h("span", { class: "heard__faces" });
  const heardText = h("span", {});
  let stamp = h("strong", {});
  const add = (picture, label, onClick) =>
    button([picture, h("span", { class: "claim__plus" }, icon("plus"))], onClick, { class: "claim__add", "aria-label": label, title: label });
  const adds = ["person", "ai"].map(kind => add(figure(kind, { look: kind === "person" ? 3 : 0 }), copy("counterAdd." + kind), () => addVoice(kind)));
  // A form with named fields, so that software looking for the page's chat finds the clerk's box and not this one.
  const form = h("form", { class: "claim", on: { submit: event => event.preventDefault() } },
    bubble, voiceList, lineBox, sourceList,
    h("div", { class: "claim__sum" }, h("p", { class: "heard claim__heard" }, faces, heardText), h("p", { class: "claim__result" }, stamp)),
    h("div", { class: "claim__adds" }, adds, add(icon("clash"), copy("counterOther"), another)));
  // With several claims on the page, each can go. styles.css hides the button of the only one.
  form.append(button(icon("close"), drop, { class: "claim__drop", "aria-label": copy("counterDrop"), title: copy("counterDrop") }));
  const element = h("div", { class: "claim-room" }, form);

  function edit() {
    show();
    changed();
  }

  function voiceItem(voice) {
    const mark = h("span", { class: "voice__figure" });
    const field = (key, label) => h("input", {
      type: "text", class: "voice__" + key, name: key, value: voice[key], maxlength: 80, autocomplete: "off", placeholder: copy(label), "aria-label": copy(label),
      on: { input(event) { voice[key] = event.currentTarget.value; edit(); } },
    });
    const name = field("name", "counterWho");
    const where = field("where", "counterWhere");
    // The menu lies unseen over its own short form: an icon and a word.
    const how = h("select", {
      class: "voice__how", name: "how",
      on: {
        change() {
          const from = /^\d+$/.test(how.value) ? claim.voices[how.value] : null;
          Object.assign(voice, { how: from ? "voice" : how.value, from });
          edit();
          if (voice.how === "else") where.focus();
        },
      },
    });
    const short = h("span", { class: "voice__short", "aria-hidden": "true" });
    const knows = h("div", { class: "voice__knows" }, h("div", { class: "voice__pick" }, short, how), where);
    const remove = button(icon("close"), () => dropVoice(voice), { class: "voice__remove" });
    let drawn = "";
    let told = "";
    return {
      element: h("li", { class: "voice" }, mark, name, knows, remove),
      name, how,
      show(index) {
        const blank = !voice.name.trim() && !voice.how;
        const role = isSource(voice) ? "source" : blank ? "unknown" : "heard";
        if (drawn !== role) mark.replaceChildren(blank ? figure("ghost", { role }) : figure(voice.kind, { role, look: lookOf(voice, claim.voices) }));
        drawn = role;
        const brief = voice.how === "voice" ? nameOf(voice.from) : voice.how === "else" ? "" : copy(voice.how === "own" ? "counterShort.own." + voice.kind : "counterShort." + (voice.how || "none"));
        if (told !== voice.how + brief) short.replaceChildren(icon(HOW_ICON[voice.how]), ...(brief ? [h("span", {}, brief)] : []));
        told = voice.how + brief;
        knows.setAttribute("data-how", voice.how || "none");
        const chosen = voice.how === "voice" ? String(claim.voices.indexOf(voice.from)) : voice.how;
        const heard = claim.voices.flatMap((other, at) => (other === voice ? [] : [[String(at), fit(copy("counterHeard", { name: nameOf(other) }))]]));
        const own = OWN[voice.kind].map(value => [value, copy(value === "self" ? "counterSelf" : "counterOwn." + voice.kind)]);
        how.replaceChildren(...[["", copy("counterHow")], ...own, ...heard, ["else", copy("counterElse")]]
          .map(([value, label]) => h("option", { value, selected: value === chosen }, label)));
        how.setAttribute("aria-label", fit(copy("counterHowFor", { name: nameOf(voice) })));
        const away = fit(copy("counterRemove", { name: nameOf(voice) }));
        remove.setAttribute("aria-label", away);
        remove.setAttribute("title", away);
        write(name, voice.name);
        write(where, voice.where);
        where.hidden = voice.how !== "else";
        this.element.setAttribute("style", "--i: " + index);
      },
    };
  }

  function sourceItem() {
    const mark = h("span", { class: "source__figure" });
    const label = h("span", { class: "source__name" });
    // Only a source that is new comes in with a movement, not one that changes places.
    const item = h("li", { class: "source is-new", on: { animationend: () => item.classList.remove("is-new") } }, mark, label);
    let drawn = "";
    return {
      element: item,
      // Before anybody is named, a source without a name stands where one will be.
      show({ name, kind, known, voice }) {
        const drawnAs = !known ? "ghost" : kind === "else" ? sourceKind(name) : kind;
        const look = voice ? lookOf(voice, claim.voices) : 0;
        const key = [drawnAs, look, name].join();
        if (drawn !== key) mark.replaceChildren(figure(drawnAs, { role: known ? "source" : "unknown", look, name }));
        drawn = key;
        label.textContent = known ? name : name && fit(copy("counterAsk", { name }));
      },
    };
  }

  // A line runs from the middle of a voice's place to the middle of its source's, both in percent: down when the
  // voices stand in a row, and across when they form a list.
  function drawLine(voice, index, at, sources) {
    if (!lines.has(voice)) {
      const line = shape("svg", { viewBox: "0 0 100 100", preserveAspectRatio: "none", focusable: "false", class: "claim__line" });
      line.append(shape("path"));
      lines.set(voice, line);
      lineBox.append(line);
    }
    const line = lines.get(voice);
    const [from, to] = [(index + .5) / claim.voices.length, (at + .5) / sources.length].map(part => (part * 100).toFixed(2));
    line.setAttribute("style", "--i: " + index);
    line.children[0].setAttribute("d", list ? `M0 ${from}C50 ${from} 50 ${to} 100 ${to}` : `M${from} 0C${from} 62 ${to} 38 ${to} 100`);
    line.children[0].setAttribute("class", sources[at].known ? "" : "is-unknown");
  }

  function forget(voice) {
    items.get(voice)?.element.remove();
    items.delete(voice);
    lines.get(voice)?.remove();
    lines.delete(voice);
  }

  function show() {
    // styles.css sizes the bubble by this text, since a textarea does not grow by itself.
    bubble.setAttribute("data-text", claim.text || copy("counterClaim"));
    for (const voice of claim.voices) {
      if (items.has(voice)) continue;
      items.set(voice, voiceItem(voice));
      voiceList.append(items.get(voice).element);
    }
    claim.voices.forEach((voice, index) => items.get(voice).show(index));
    for (const add of adds) add.hidden = claim.voices.length >= MAX_VOICES;

    const { heard, atMost, sources: counted } = countSources(claim.voices, nameOf);
    const sources = counted.length > 0 ? counted : [{ name: "", kind: "else", known: false, voice: null, voices: claim.voices }];
    // Each source stands near the middle of its voices, so the lines cross as little as they can.
    const middle = source => source.voices.reduce((sum, voice) => sum + claim.voices.indexOf(voice), 0) / source.voices.length;
    sources.sort((a, b) => middle(a) - middle(b));
    claim.voices.forEach((voice, index) => {
      const at = sources.findIndex(source => source.voices.includes(voice));
      if (at >= 0) return drawLine(voice, index, at, sources);
      lines.get(voice)?.remove();
      lines.delete(voice);
    });
    shown = new Map(sources.map(source => {
      const key = source.voice ?? source.voices[0];
      const item = shown.get(key) ?? sourceItem();
      item.show(source);
      return [key, item];
    }));
    const places = [...shown.values()].map(item => item.element);
    if (places.length !== sourceList.children.length || places.some((item, at) => item !== sourceList.children[at])) sourceList.replaceChildren(...places);

    form.setAttribute("style", `--voices: ${claim.voices.length}; --sources: ${sources.length}`);
    form.setAttribute("data-shape", list ? "list" : "row");
    // Beside one source, or two under a short row, there is room for the count and the stamp.
    form.setAttribute("data-sources", sources.length === 1 ? "one" : sources.length === 2 && claim.voices.length < 4 ? "two" : "many");
    const count = counted.length;
    const said = count ? copy(atMost ? "counterAtMost" : count === 1 ? "oneSource" : "sources", { count }) : copy("counterNone");
    // A new stamp for a new count, so that it lands again.
    if (stamp.textContent !== said) {
      const next = h("strong", {}, said);
      stamp.replaceWith(next);
      stamp = next;
    }
    stamp.setAttribute("class", "decision claim__stamp decision--" + (count === 0 ? "pending" : count < heard ? "hold" : "go"));
    const crowd = claim.voices.filter(voice => voice.name.trim() || voice.how).slice(0, 5);
    faces.replaceChildren(...crowd.map(voice => figure(voice.kind, { look: lookOf(voice, claim.voices) })));
    heardText.textContent = heard ? copy(heard === 1 ? "oneVoice" : "voices", { count: heard }) : "";
    result = heard ? copy("counterSaid", { voices: heardText.textContent, sources: said }) : "";
  }

  function addVoice(kind) {
    const voice = newVoice(kind);
    claim.voices.push(voice);
    reshape();
    edit();
    items.get(voice).name.focus();
  }

  function dropVoice(voice) {
    if (claim.voices.length === 1 && drop()) return;
    const at = claim.voices.indexOf(voice);
    const name = voice.name.trim();
    claim.voices.splice(at, 1);
    // Whoever heard it from this voice still did.
    for (const other of claim.voices) {
      if (other.from === voice) Object.assign(other, name ? { how: "else", from: null, where: name } : { how: "", from: null });
    }
    forget(voice);
    if (claim.voices.length === 0) claim.voices.push(newVoice());
    reshape();
    edit();
    items.get(claim.voices[Math.min(at, claim.voices.length - 1)]).name.focus();
  }

  // Whether the voices fit in one row. True when that changed, so the lines have to be drawn again.
  function reshape() {
    const width = element.clientWidth;
    const next = width > 0 && width / claim.voices.length < ROOM;
    if (!width || next === list) return false;
    list = next;
    return true;
  }

  // Moves the focus to the first thing nobody has said yet: the claim, a name, or how a voice knows.
  function focusOpen() {
    const open = [
      [!claim.text.trim(), () => text],
      ...claim.voices.flatMap(voice => [[!voice.name.trim(), () => items.get(voice).name], [!voice.how, () => items.get(voice).how]]),
    ].find(([missing]) => missing);
    open?.[1]().focus();
    return Boolean(open);
  }

  show();
  if (globalThis.ResizeObserver) new ResizeObserver(() => reshape() && show()).observe(element);
  return { element, text, focusOpen, result: () => result, digest: () => claimDigest(claim, nameOf) };
}

/**
 * The counter as `element`, and the row of buttons under it as `tools`: they start it afresh, load an example or let the
 * visitor paste messages. `store` keeps what the visitor has put in, as `claims`, while they look at another page or switch
 * languages, and in `past` what was replaced since they last typed, which they can bring back. `paste` goes to the box
 * on the home page, which reads whole conversations. `load(claims)` puts other claims in, `focusOpen()` goes to the
 * first thing nobody has said yet, and is false when there is none, and `digest()` is what it shows.
 */
export function sourceCounter(copy, store, paste) {
  store.past ??= [];
  store.example ??= "library";
  let claims = store.claims ?? example(copy, store.example);
  let blocks = [];

  const list = h("div", { class: "counter__claims" });
  const said = h("p", { class: "sr-only", role: "status" });
  // An example draws itself step by step: slowly the first time, and quickly when the visitor picks another.
  const element = h("section", { class: "counter" + (store.seen ? "" : " is-opening"), "aria-label": copy("counter") }, list, said);
  store.seen = true;

  const tool = (name, label, onClick, css = "") => button([icon(name), h("span", {}, copy(label))], onClick, { class: ("tool " + css).trim() });
  const fresh = () => {
    load([{ text: "", voices: [newVoice(), newVoice()] }]);
    blocks[0].text.focus();
  };
  const start = tool("pencil", "counterStart", fresh, "tool--main");
  const again = tool("again", "counterAgain", fresh, "tool--main");
  const undo = tool("undo", "counterUndo", () => {
    claims = store.claims = store.past.pop();
    draw();
    blocks[0].text.focus();
  });
  const picks = Object.entries(EXAMPLE_ICONS).map(([id, name]) => ({
    id,
    element: tool(name, "exampleName." + id, () => {
      keep();
      store.claims = undefined;
      store.example = id;
      claims = example(copy, id);
      element.classList.add("is-opening", "is-quick");
      draw();
    }),
  }));
  const tools = h("div", { class: "tools" }, start, again, undo,
    h("div", { class: "tools__examples", role: "group", "aria-label": copy("examples") }, picks.map(pick => pick.element)), tool("page", "counterPaste", paste));

  function tell() {
    start.hidden = Boolean(store.claims);
    again.hidden = !store.claims;
    undo.hidden = store.past.length === 0;
    for (const pick of picks) pick.element.setAttribute("aria-pressed", String(!store.claims && store.example === pick.id));
    list.setAttribute("data-claims", claims.length > 1 ? "several" : "one");
    const results = blocks.map(block => block.result()).filter(Boolean).join(" ");
    if (said.textContent !== results) said.textContent = results;
  }

  function changed() {
    store.claims = claims;
    store.past = [];
    element.classList.remove("is-opening");
    tell();
  }

  function blockFor(claim) {
    const block = claimBlock(claim, {
      copy, changed,
      // The last voice takes its whole claim away, unless that is the only claim.
      drop() {
        if (claims.length === 1) return false;
        const before = claims;
        claims = claims.filter(other => other !== claim);
        blocks = blocks.filter(other => other !== block);
        block.element.remove();
        changed();
        if (!isEmpty(claim)) store.past.push(before);
        tell();
        blocks[0].text.focus();
        return true;
      },
      // Someone says something else.
      another() {
        const next = { text: "", voices: [newVoice(), newVoice()] };
        const at = claims.indexOf(claim) + 1;
        claims.splice(at, 0, next);
        blocks.splice(at, 0, blockFor(next));
        list.replaceChildren(...blocks.map(item => item.element));
        changed();
        blocks[at].text.focus();
      },
    });
    return block;
  }

  function draw() {
    blocks = claims.map(blockFor);
    list.replaceChildren(...blocks.map(block => block.element));
    tell();
  }

  // What the visitor put in comes back with Undo.
  function keep() {
    if (store.claims && !store.claims.every(isEmpty)) store.past.push(store.claims);
  }

  function load(next) {
    keep();
    claims = store.claims = next;
    element.classList.remove("is-opening");
    draw();
  }

  draw();
  return { element, tools, load, focusOpen: () => blocks.some(block => block.focusOpen()), digest: () => ({ example: !store.claims, claims: blocks.map(block => block.digest()) }) };
}
