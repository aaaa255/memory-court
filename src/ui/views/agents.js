import { caseRecord } from "../../agent/court.js";
import { linkText } from "../../agent/shared-source.js";
import { connection, examplePairs } from "../../agent/web-map.js";
import { weighEvidence } from "../../agent/weigh.js";
import { tick } from "../components/bench.js";
import { figure } from "../components/figures.js";
import { icon } from "../components/icons.js";
import { AGENT_ADDRESS } from "../config.js";
import { button, h } from "../dom.js";
import { textParts } from "../i18n.js";
import { webHref } from "../router.js";

/* For whoever has an agent of their own: it can ask this site, by one address. The page plays the three questions it
   can ask. The answers come from the same functions that answer other sites' agents (bridge/bridge-actions.js). */

const THINK_MS = 650;

/** `loadWeb()` and `loadCases()` promise the map of agent sites and the cases, or null when they cannot be read. */
export function agentsView(copy, locale, { loadWeb, loadCases }) {
  const motion = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const stamp = (text, kind) => h("strong", { class: "decision decision--" + kind }, text);

  // Each question, and its answer.
  const QUESTIONS = {
    weigh: {
      sign: "count",
      async play() {
        const [ana, bo] = [copy("exampleAna"), copy("exampleBo")];
        const { independentSources: count, answers } = weighEvidence({ question: "?", reports: [
          { source: ana, answer: "yes", basis: "observed" }, { source: bo, answer: "yes", basis: "heard", from: ana },
        ] });
        const [source] = answers[0].sources;
        return {
          asks: copy("agentSays.weigh", { first: ana, second: bo }),
          answer: [stamp(copy(count === 1 ? "oneSource" : "sources", { count }), "hold"), h("span", { class: "talk__face" }, figure("person", { role: "source" }), source)],
        };
      },
    },
    shared: {
      sign: "map",
      async play() {
        const web = await loadWeb();
        const pair = web && examplePairs(web, "spare-hours", "deadline-desk").asks;
        if (!pair) return null;
        const link = connection(web, ...pair);
        const [first, second] = pair.map(id => web.nodes.get(id).label);
        return {
          asks: copy("agentSays.shared", { first, second }),
          answer: [stamp(copy(link.kind === "none" ? "webStampNone" : "webStampOne"), link.kind === "none" ? "go" : "hold"), h("a", { href: webHref(...pair) }, linkText(web, link, copy))],
        };
      },
    },
    case: {
      sign: "replay",
      async play() {
        const [first] = await loadCases() ?? [];
        if (!first) return null;
        const { title, judges } = caseRecord(first, { locale });
        return {
          asks: copy("agentSays.case", { title }),
          answer: h("span", { class: "talk__judges" }, judges.map(({ id, name, correct, of }) =>
            h("span", { class: "talk__face" }, figure("judge", { look: id }), name, tick(correct === of, copy)))),
        };
      },
    },
  };

  const asks = h("p", { class: "talk__says" });
  const answer = h("div", { class: "talk__says talk__says--back" });
  const back = h("div", { class: "talk__row talk__row--back", role: "status" }, h("span", { class: "talk__who" }, figure("clerk"), copy("siteName")), answer);
  const dots = () => h("span", { class: "boot__dots talk__dots", "aria-hidden": "true" }, h("span"), h("span"), h("span"));
  let turn = 0;
  const picks = Object.entries(QUESTIONS).map(([id, { sign }]) => ({
    id, element: button([icon(sign), h("span", {}, copy("agentAsk." + id))], () => play(id), { class: "tool" }),
  }));

  async function play(id, wait = motion ? THINK_MS : 0) {
    const mine = ++turn;
    for (const pick of picks) pick.element.setAttribute("aria-pressed", String(pick.id === id));
    const said = await QUESTIONS[id].play();
    if (mine !== turn) return;
    asks.replaceChildren(said ? said.asks : copy("agentAsk." + id));
    answer.replaceChildren(dots());
    if (wait > 0) await new Promise(resolve => setTimeout(resolve, wait));
    if (mine === turn) answer.replaceChildren(...(said ? [said.answer].flat() : [copy("agentNoAnswer")]));
  }

  // The address, and a button that copies it. Without the clipboard it is selected, to be copied by hand.
  const address = h("code", { class: "address__text", tabindex: 0 }, AGENT_ADDRESS);
  const copied = h("span", { role: "status" }, copy("agentCopy"));
  const sign = h("span", {}, icon("copy"));
  let timer = 0;
  const copier = button([sign, copied], async () => {
    const done = await navigator.clipboard.writeText(AGENT_ADDRESS).then(() => true, () => false);
    if (!done) return getSelection().selectAllChildren(address);
    sign.replaceChildren(icon("done"));
    copied.textContent = copy("agentCopied");
    clearTimeout(timer);
    timer = setTimeout(() => {
      sign.replaceChildren(icon("copy"));
      copied.textContent = copy("agentCopy");
    }, 2400);
  }, { class: "tool tool--main address__copy" });

  // The sites whose agents can ask this one, by the map.
  const askers = h("p", { class: "askers", hidden: true });
  loadWeb().then(web => {
    const self = web && [...web.nodes.values()].find(node => node.network === AGENT_ADDRESS)?.id;
    const others = self ? web.askedBy.get(self).filter(id => web.nodes.get(id).listed) : [];
    if (others.length === 0) return;
    askers.append(copy("agentWho"), ...others.map((id, index) => h("a", { class: "tool", href: webHref(id, self) }, figure("ai", { look: index }), web.nodes.get(id).label)));
    askers.hidden = false;
  });

  const element = h("div", { class: "page-width agents-page" },
    h("h1", { class: "headline" }, textParts(copy, "agentTitle", { accent: h("span", { class: "headline__accent" }, copy("agentTitleAccent")) })),
    h("section", { class: "talk", "aria-label": copy("agentAsks") },
      h("div", { class: "talk__row" }, h("span", { class: "talk__who" }, figure("ai", { look: 2 }), copy("agentYours")), asks),
      back,
      h("div", { class: "address" }, h("p", { class: "address__what" }, icon("plug"), copy("agentAddress")), address, copier)),
    h("div", { class: "tools", role: "group", "aria-label": copy("agentAsks") }, picks.map(pick => pick.element)),
    askers);
  play("weigh", 0);
  return {
    element,
    dispose() {
      turn++;
      clearTimeout(timer);
    },
  };
}
