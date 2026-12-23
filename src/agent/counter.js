import { partners } from "../ui/config.js";
import { MAX_REPORTS, nameKey, weighEvidence } from "./weigh.js";

/* What the source counter holds. A claim is a `text` and its `voices`: everyone and everything the visitor heard
   it from. A voice is a "person", an "ai" or a "record", with a `name` and `how` it knows: "own" when it saw for
   itself, "self" when it is about its own plans or work, "voice" when it heard it from the voice in `from`, "else"
   when it got it from `where`, which is not on the list, and "" while the visitor does not know. weighEvidence does
   the counting, so the page, its clerk and other sites' agents all get the same count. */

export const MAX_VOICES = MAX_REPORTS;

/** Whether the trail ends at this voice: it knows for itself. */
export const isSource = voice => voice.how === "own" || voice.how === "self";

export const newVoice = (kind = "person", name = "", how = "", from = null) => ({ kind, name, how, from, where: "" });

const isBlank = voice => !voice.name.trim() && !voice.how;

export const isEmpty = ({ text, voices }) => !text.trim() && voices.every(isBlank);

function reportOf(voice, nameOf) {
  const source = nameOf(voice);
  const from = voice.how === "voice" ? nameOf(voice.from) : voice.how === "else" ? voice.where.trim() : "";
  // Two voices with one name are one source, and nobody hears a thing from themselves.
  const told = from && nameKey(from) !== nameKey(source);
  const basis = told ? (voice.how === "voice" ? "heard" : "read") : { own: "observed", self: "self" }[voice.how] ?? "unstated";
  return { source, answer: "yes", basis, ...(told ? { from } : {}) };
}

/**
 * The sources behind a claim's voices. `nameOf` names each voice, also one that has no name yet. When it is not known
 * how a source knows, it may lead back to one of the others, so the count is then only the most there can be.
 *
 * @returns {{heard: number, atMost: boolean, sources: {name: string, kind: string, known: boolean, voice?: object, voices: object[]}[]}}
 *   For each source, `voice` is the source itself when it is on the list, or else its `kind` is "else". `voices` are
 *   those that lead back to it.
 */
export function countSources(voices, nameOf) {
  const heard = voices.filter(voice => !isBlank(voice));
  const sources = [];
  const reports = heard.length ? weighEvidence({ question: "?", reports: heard.map(voice => reportOf(voice, nameOf)) }).reports : [];
  reports.forEach(({ tracesTo: name }, index) => {
    let source = sources.find(item => item.name === name);
    if (!source) {
      const listed = voices.filter(voice => nameKey(nameOf(voice)) === nameKey(name));
      source = {
        name, kind: listed[0]?.kind ?? "else", known: listed.length === 0 || listed.some(isSource),
        voice: listed[0], voices: [],
      };
      sources.push(source);
    }
    source.voices.push(heard[index]);
  });
  return { heard: heard.length, atMost: sources.length > 1 && sources.some(source => !source.known), sources };
}

/** One claim as the counter shows it, for the clerk. */
export function claimDigest({ text, voices }, nameOf) {
  const { atMost, sources } = countSources(voices, nameOf);
  const knows = voice => ({
    own: "firsthand", self: "its own plan or work", voice: voice.from && nameOf(voice.from), else: voice.where.trim(),
  })[voice.how] || "not said";
  return {
    claim: text,
    voices: voices.filter(voice => !isBlank(voice)).map(voice => ({ who: nameOf(voice), kind: voice.kind, knowsFrom: knows(voice) })),
    [atMost ? "independentSourcesAtMost" : "independentSources"]: sources.length,
    sources: sources.map(({ name, known }) => (known ? name : name + " (how they know is not said)")),
  };
}

/**
 * Reports that weighEvidence has weighed, as claims for the counter: one for each answer, without the reports that
 * were taken back or whose source was. A report's `ai` does not change the count, only how its source is drawn.
 */
export function claimsFrom({ reports }, weighed) {
  const claims = new Map();
  const standing = reports.flatMap((report, index) => {
    const { source, answer, standing: gone } = weighed.reports[index];
    if (gone) return [];
    const isAi = report.ai || partners.some(site => nameKey(site.name) === nameKey(source));
    const kind = report.basis === "record" ? "record" : isAi ? "ai" : "person";
    // Only a person has plans of their own to tell about.
    const voice = newVoice(kind, source, report.basis === "unstated" ? "" : report.basis === "self" && kind === "person" ? "self" : "own");
    if (!claims.has(answer)) claims.set(answer, { text: weighed.question + " " + answer, voices: [] });
    claims.get(answer).voices.push(voice);
    return [{ voice, from: (report.from ?? "").trim(), voices: claims.get(answer).voices }];
  });
  for (const { voice, from, voices } of standing) {
    if (!from || nameKey(from) === nameKey(voice.name)) continue;
    const told = voices.find(other => nameKey(other.name) === nameKey(from));
    Object.assign(voice, told ? { how: "voice", from: told } : { how: "else", where: from });
  }
  return [...claims.values()];
}
