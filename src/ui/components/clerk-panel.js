import { button, h } from "../dom.js";
import { figure } from "./figures.js";
import { icon } from "./icons.js";

/* How the clerk's panel arranges the assistant runtime's parts, which runtime/ui.js puts in the slots of #agent-app.
   The runtime finds its parts by their ids, so they work wherever they stand in the panel. */

// Questions to press. The first button asks one site and then another, which asks the first one itself: that is how two
// sites agree on one source.
const PROMPTS = [
  [["deadline", () => figure("ai")], ["spare", () => figure("ai", { look: 1 })]],
  [["replay", () => icon("replay")]],
];

/**
 * Put the parts in the order a visitor needs them. Without a key the settings come before the chat, and in them the
 * buttons that need no key to copy come first. What the clerk can do, and the runtime's developer view, go to the
 * fold at the end of the panel.
 */
export function arrangePanel(app, needsKey) {
  const slot = name => app.querySelector(`[data-ns-slot="${name}"]`);
  app.dataset.key = needsKey ? "none" : "set";
  if (needsKey) slot("chat").before(slot("settings"));
  const actions = app.querySelector(".ns-action-status");
  if (actions) slot("agents").before(actions);

  const settings = app.querySelector(".ns-settings-body");
  const hint = settings.querySelector("#ns-profile-hint");
  const accounts = ["#ns-connect-otari", "#ns-connect-otari-eu", "#ns-connect-openrouter"].map(id => settings.querySelector(id)).filter(Boolean);
  for (const account of accounts) {
    account.setAttribute("aria-label", account.textContent);
    account.textContent = account.textContent.replace(/^Connect with /, "");
  }
  settings.prepend(settings.querySelector("#ns-in-use"), ...(accounts.length > 0 ? [h("div", { class: "clerk-accounts" }, icon("plug"), accounts)] : []),
    settings.querySelector("label:has(#ns-key)"), settings.querySelector(".ns-start-actions"), hint, settings.querySelector(".ns-key-help"));
  // The runtime starts with a long how-to here. Later hints, such as a wrong model name, are worth reading.
  if (needsKey) hint.textContent = "";
}

/**
 * A row of questions to press, over the chat's field. Pressing one sends it, and its button moves on to the next
 * question. A new chat starts them over. While the clerk answers, they do nothing.
 */
export function clerkPrompts(app) {
  const element = h("div", { class: "clerk-prompts", role: "group" });
  const steps = PROMPTS.map(() => 0);
  let copy = null;
  function press(row) {
    if (app.querySelector(".ns-inputbar").dataset.turnActive === "true") return;
    app.querySelector("#ns-input").value = copy("clerkPromptText." + PROMPTS[row][steps[row]][0]);
    app.querySelector("#ns-send").click();
    steps[row] = (steps[row] + 1) % PROMPTS[row].length;
    draw(row);
  }
  const buttons = PROMPTS.map((_, row) => button([], () => press(row), { class: "clerk-prompt" }));
  function draw(row) {
    const [id, picture] = PROMPTS[row][steps[row]];
    buttons[row].replaceChildren(picture(), h("span", {}, copy("clerkPrompt." + id)));
  }
  element.append(...buttons);
  app.querySelector("#ns-newchat").addEventListener("click", () => {
    steps.fill(0);
    PROMPTS.forEach((_, row) => draw(row));
  });
  return {
    element,
    label(next) {
      copy = next;
      element.setAttribute("aria-label", copy("examples"));
      PROMPTS.forEach((_, row) => draw(row));
    },
  };
}
