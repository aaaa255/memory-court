import { button, h } from "../dom.js";
import { formatExhibitList } from "../i18n.js";
import { exhibitNumber, removalIds, whatIfChoices } from "../model.js";
import { icon } from "./icons.js";

/* The what-if menu for one exhibit: take it back, take it out, or change how its author knows. Removing an exhibit that
   others cite asks first. */

export function whatIfMenu(model, exhibit, copy, locale, onEdit, onOpen) {
  const { id, type } = exhibit;
  const dependentIds = removalIds(model.caseData, id).slice(1);
  const offered = whatIfChoices(exhibit);
  const confirmation = h("div", { class: "what-if__section", hidden: true },
    h("p", {}, copy("confirmRemove", {
      numbers: formatExhibitList(dependentIds.map(dependent => exhibitNumber(model, dependent)), locale),
      count: dependentIds.length + 1,
    })),
    h("div", { class: "action-row" },
      button(copy("remove"), () => onEdit(id, "remove"), { class: "button button--danger button--small" }),
      button(copy("cancel"), () => {
        confirmation.hidden = true;
        remove.focus();
      }, { class: "button button--outline button--small" })));
  const remove = button([icon("close"), copy("removeExhibit")], () => {
    if (!dependentIds.length) onEdit(id, "remove");
    else {
      confirmation.hidden = !confirmation.hidden;
      if (!confirmation.hidden) confirmation.querySelector("button")?.focus();
    }
  }, { class: "menu-action" });
  const choices = [
    ["observed", "firsthand", "eye"], ["self", "saysSelf", "own"], ["unstated", "gaveNoSource", "ask"],
  ].filter(([basis]) => offered.includes(basis));

  return h("details", { class: "what-if", on: { toggle: event => { if (event.currentTarget.open) onOpen(); } } },
    h("summary", { title: copy("whatIf"), "aria-label": copy("whatIfFor", { number: exhibitNumber(model, id) }) }, icon("more")),
    h("div", { class: "what-if__panel" },
      h("p", { class: "what-if__title" }, copy("whatIf")),
      offered.includes("retract") && button([icon("undo"), copy("retractExhibit")], () => onEdit(id, "retract"),
        { class: "menu-action" }),
      remove, confirmation,
      type === "statement" && choices.map(([basis, key, name]) => button([icon(name), copy(key)],
        () => onEdit(id, "change-basis", basis), { class: "menu-action" }))));
}
