// Registers Memory Court's operations with the assistant runtime in runtime/. agent-manifest.json loads this module
// through "actions.module", and only the names in "actions.agentTools" become the clerk's tools, called website_<name>.
// Each action wraps one method of the page object, App.page (src/ui/main.js), which runs the page's own view
// functions: the clerk and the page's buttons follow one set of rules. The words the model reads are in
// src/agent/tools.js. Import the page object by the URL main.js uses, or the actions get a second, empty copy.
import { WEIGH_ON_PAGE, toolSpecs } from "./src/agent/tools.js";
import { App } from "./src/ui/app.js";

/**
 * The page's operations as actions. Reads change nothing; writes change only what the visitor can undo on the
 * page (open another case, move the replay, undo every what-if, or undo what the counter drew), so none
 * of them needs a confirmation dialog.
 */
class SiteActions {
  // Which App.page method each action calls.
  static METHODS = {
    get_court_state: "getState",
    read_case: "readCase",
    weigh_evidence: "weighEvidence",
    check_shared_source: "checkSharedSource",
    open_case: "openCase",
    set_replay: "setReplay",
    what_if: "whatIf",
    reset_what_ifs: "resetWhatIfs",
    show_page: "showPage",
  };

  /**
   * Register every action. Waits for the case library, so the case ids become an enum.
   *
   * :param actions: The runtime registry facade with a register(definition) method.
   */
  static async registerActions(actions) {
    await App.page.ready;
    const specs = toolSpecs(App.page.caseIds());
    Object.assign(specs.weigh_evidence, WEIGH_ON_PAGE);
    for (const [name, method] of Object.entries(SiteActions.METHODS)) {
      actions.register({ ...specs[name], execute: args => App.page[method]({ ...args }) });
    }
  }
}

// The runtime calls the module's registerActions export.
export const registerActions = SiteActions.registerActions;
