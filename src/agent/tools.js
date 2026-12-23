import { judges } from "../engine/index.js";
import { locales } from "../ui/locales/index.js";
import { BASES, MAX_REPORTS } from "./weigh.js";

/* The clerk's tools as the model sees them: name, effect, description and input. The page's actions (site-actions.js)
   and the reads this site shares with other agent sites (bridge/bridge-actions.js) both start from these, so the
   page's clerk and another site's agent read the same words. Every model call sends them, so keep them short. */

export const CHANGES = Object.freeze(["retract", "remove", "observed", "self", "unstated"]);
export const PAGES = Object.freeze(["home", "count", "docket", "judges", "web", "agents"]);

const object = (properties = {}, required = []) => ({
  type: "object", additionalProperties: false, properties, ...(required.length ? { required } : {}),
});

const WEIGH = "Count the independent sources behind reports on one question, and show how each of the court's four judges rules on them. Call it when someone describes several reports, such as \"Bo and Cy heard it from Ana; the release calendar says Monday\". If it is unclear how a source knows, use unstated. It counts where reports come from; it cannot tell whether a report is true.";

/** What differs in the page's own weigh_evidence: the source counter also draws the reports. */
export const WEIGH_ON_PAGE = Object.freeze({
  effect: "write",
  description: WEIGH + " On the home and count pages it also draws them in the visitor's source counter, which they can undo, so call it only when the visitor asks for a count.",
});

/**
 * @param {string[]} caseIds The ids of the cases that loaded, for an enum the model cannot step outside.
 * @returns {Record<string, {name: string, effect: string, description: string, inputSchema: object}>}
 */
export function toolSpecs(caseIds) {
  const judgeIds = Object.keys(judges);
  const caseId = caseIds.length
    ? { type: "string", enum: caseIds, description: "Case id from website_get_court_state." }
    : { type: "string", minLength: 1, maxLength: 80, description: "Case id from website_get_court_state." };
  const timeline = { type: "string", minLength: 1, maxLength: 80, description: "\"original\" (default) or another timeline id of the case." };
  const exhibit = description => ({ type: "integer", minimum: 1, maximum: 99, description });
  const judge = side => ({ type: "string", enum: judgeIds, description: `Judge on the ${side}.` });
  const language = { type: "string", enum: Object.keys(locales), description: "Language for the text." };
  const agentSite = description => ({ type: "string", minLength: 1, maxLength: 200, description });
  const specs = [
    {
      name: "get_court_state",
      effect: "read",
      description: "Read what the Memory Court page shows now: the page and language, the cases and judges, the partner sites' links, and for an open case the exhibit on screen, both judges' verdicts there, where they first split, any what-ifs and the answer key at this exhibit; or the two agent sites being compared; or what the source counter holds, where example true means the visitor has put in nothing yet. Call it before answering about the page, and again in each turn that needs it: the visitor can also use the page.",
      inputSchema: object(),
    },
    {
      name: "read_case",
      effect: "read",
      description: "Read one case in full without changing the page: each exhibit (#n, who, what they say, how they know, what it traces back to), the answer key, and each judge's score, first mistake and verdict changes. Call it to explain a case or to find where a judge goes wrong.",
      inputSchema: object({ caseId, timeline, language }, ["caseId"]),
    },
    {
      name: "weigh_evidence",
      effect: "read",
      description: WEIGH + " Changes nothing on the page.",
      inputSchema: object({
        question: { type: "string", minLength: 1, maxLength: 200, description: "What the reports answer, such as \"When is the launch?\"" },
        reports: {
          type: "array", minItems: 1, maxItems: MAX_REPORTS, description: "The reports, in the order they were made.",
          items: object({
            source: { type: "string", minLength: 1, maxLength: 80, description: "Who or what gave it: a person, a site or a record." },
            answer: { type: "string", minLength: 1, maxLength: 80, description: "Its answer. Use the same words for reports that agree." },
            basis: {
              type: "string", enum: BASES,
              description: "How the source knows: record (it is the document or log), observed (saw it firsthand), read (read it in the record named in from), heard (heard it from the source named in from), self (about their own work), unstated (gave no source).",
            },
            from: { type: "string", maxLength: 80, description: "Where it got the answer, named as in that source's own report. Needed for read and heard." },
            ai: { type: "boolean", description: "True when the source is an AI." },
            interested: { type: "boolean", description: "True when the source gains if the answer is believed." },
            withdrawn: { type: "boolean", description: "True when the source later took it back." },
          }, ["source", "answer", "basis"]),
        },
      }, ["question", "reports"]),
    },
    {
      name: "check_shared_source",
      effect: "read",
      description: "Check whether two agent sites from the open agentic web challenge's directory can pass on each other's answers, or a third site's, by the network files they publish. Call it before treating two agreeing agent sites as two sources. Changes nothing on the page.",
      inputSchema: object({
        site: agentSite("An agent site's name in the directory, or its web address."), other: agentSite("The other site, named the same way."),
      }, ["site", "other"]),
    },
    {
      name: "open_case",
      effect: "write",
      description: "Open a case on the page at an exhibit, with a timeline and two judges. Drops any what-ifs. Call it only when the visitor asks to see a case. Returns the new page state, or ok false with a reason.",
      inputSchema: object({
        caseId, timeline, exhibit: exhibit("Exhibit #n to show. Default: the first."), left: judge("left"), right: judge("right"),
      }, ["caseId"]),
    },
    {
      name: "set_replay",
      effect: "write",
      description: "In the open case, show another exhibit or other judges, keeping any what-ifs. Call it only when the visitor asks. Returns the new page state, or ok false with a reason.",
      inputSchema: object({ exhibit: exhibit("Exhibit #n to show."), left: judge("left"), right: judge("right") }),
    },
    {
      name: "what_if",
      effect: "write",
      description: "In the open case, change one exhibit as the page's what-if menu does, and show it. Call it only when the visitor asks, with numbers from the latest state: a what-if can renumber exhibits. The visitor can undo it. Returns the new page state, or ok false with a reason.",
      inputSchema: object({
        exhibit: exhibit("Exhibit #n to change."),
        change: {
          type: "string", enum: CHANGES,
          description: "retract: its author withdraws it here. remove: it was never said, and exhibits that rely on it go too. observed, self, unstated: a statement's author saw it firsthand, says it about their own work, or gave no source.",
        },
      }, ["exhibit", "change"]),
    },
    {
      name: "reset_what_ifs",
      effect: "write",
      description: "Undo every what-if in the open case and show its timeline as written. Call it only when the visitor asks.",
      inputSchema: object(),
    },
    {
      name: "show_page",
      effect: "write",
      description: "Show the home page, the source counter (count), the case replays (docket), the judges' scores (judges), the AI map (web), which draws the link between two agent sites, or how other agents ask this site (agents), or switch the page's language. Call it only when the visitor asks.",
      inputSchema: object({
        page: { type: "string", enum: PAGES, description: "Page to show." }, language,
        site: agentSite("For web: an agent site to compare."), other: agentSite("For web: the site to compare it with."),
      }),
    },
  ];
  return Object.fromEntries(specs.map(spec => [spec.name, spec]));
}
