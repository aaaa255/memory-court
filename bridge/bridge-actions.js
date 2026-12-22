// The reads Memory Court shares with other agent sites, through its action bridge. The build names this file in
// bridge/agent-manifest.json. When another site's assistant calls the memory_court network, the bridge loads it in a
// hidden frame on this site's origin, which has no page: these reads use the case files, the map of agent sites and
// the court's engine directly, never the page. Only the names in agent-manifest.json "actions.agentTools" reach a
// partner's agents.
import { caseRecord } from "../src/agent/court.js";
import { checkSharedSource } from "../src/agent/shared-source.js";
import { toolSpecs } from "../src/agent/tools.js";
import { weighEvidence } from "../src/agent/weigh.js";
import { loadAgentWeb, loadLibrary } from "../src/ui/data.js";

/**
 * Shares three reads with every site. They return only what anyone can see on the public site, or what the caller
 * itself sends, so callerOrigins is "*". The page's own actions of the same names take the same input.
 */
class BridgeActions {
  static EVERY_SITE = ["*"];

  /**
   * Register the shared reads, once the case files have loaded or failed to.
   *
   * :param actions: The runtime registry facade with a register(definition) method.
   */
  static async registerActions(actions) {
    // Only read_case needs the case files, so when they cannot be read the other reads still answer.
    const library = await loadLibrary().catch(() => null);
    const specs = toolSpecs(library?.cases.map(item => item.id) ?? []);
    const shared = { availability: "bridge", callerOrigins: BridgeActions.EVERY_SITE };
    actions.register({
      ...specs.read_case,
      ...shared,
      execute: ({ caseId, timeline, language = "en" }) => {
        if (!library) return { ok: false, reason: "The case files could not be read. Try again later." };
        const original = library.cases.find(item => item.id === caseId);
        return original ? caseRecord(original, { timeline, locale: language })
          : { ok: false, reason: `There is no case "${caseId}".`, field: "caseId" };
      },
    });
    actions.register({ ...specs.weigh_evidence, ...shared, execute: args => weighEvidence(args) });
    actions.register({ ...specs.check_shared_source, ...shared, execute: args => checkSharedSource(args, loadAgentWeb) });
  }
}

// The bridge calls the module's registerActions export.
export const registerActions = BridgeActions.registerActions;
