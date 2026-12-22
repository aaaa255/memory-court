import { webIndex } from "../agent/web-map.js";
import { load } from "../engine/index.js";

const indexUrl = new URL("../../cases/index.json", import.meta.url);
const agentWebUrl = new URL("../../data/agent-web.json", import.meta.url);

/* Problems are kept as interface text keys with their values, so the page can show them in whatever language is
   chosen when it draws them. The engine's own validation messages are English text and stay as they are. */
const problem = (key, values) => ({ key, values });

class LibraryError extends Error {
  constructor(message) {
    super(message.key);
    this.problem = message;
  }
}

async function fetchJSON(fetcher, url, id) {
  const response = await fetcher(url);
  if (!response.ok) throw new LibraryError(problem("caseLoadMessage", { case: id, status: response.status }));
  return response.json();
}

/** Unreadable case files become individual diagnostics: text keys with values, or engine messages. */
export async function loadLibrary(fetcher = globalThis.fetch) {
  const index = await fetchJSON(fetcher, indexUrl, "cases/index.json");
  if (!Array.isArray(index)) throw new LibraryError(problem("invalidIndex"));

  const registered = new Set();
  const items = await Promise.all(index.map(async (entry, position) => {
    const id = entry?.id;
    if (typeof id !== "string" || !/^[a-z0-9][a-z0-9_.-]*$/i.test(id) || registered.has(id)) {
      return { id: id ?? "#" + (position + 1), errors: [problem("invalidIndex")], warnings: [] };
    }
    registered.add(id);
    try {
      const raw = await fetchJSON(fetcher, new URL(encodeURIComponent(id) + "/case.json", indexUrl), id);
      const result = load(raw);
      if (result.case && result.case.id !== id) {
        return { id, errors: [problem("invalidCaseId", { actual: result.case.id, expected: id })], warnings: [] };
      }
      return { id, ...result };
    } catch (error) {
      return { id, errors: [error.problem ?? error.message], warnings: [] };
    }
  }));
  return {
    cases: items.filter(item => item.case).map(item => item.case),
    errors: items.filter(item => item.errors.length > 0),
    warnings: items.filter(item => item.warnings.length > 0),
  };
}

let agentWeb;

/** The map of agent sites, read once and ready for questions. A read that failed is tried again on the next call. */
export function loadAgentWeb(fetcher = globalThis.fetch) {
  agentWeb ??= fetchJSON(fetcher, agentWebUrl, "data/agent-web.json").then(webIndex).catch(error => {
    agentWeb = undefined;
    throw error;
  });
  return agentWeb;
}

/** A problem in the language the page is drawn in. */
export function problemText(copy, message) {
  return typeof message === "string" ? message : copy(message.key, message.values);
}
