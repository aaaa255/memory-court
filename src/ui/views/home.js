import { startBackdrop } from "../components/backdrop.js";
import { splitCard } from "../components/split-card.js";
import { h } from "../dom.js";

export function homeView(copy, cases, locale) {
  const lines = h("canvas", { class: "cover__lines" });
  const backdrop = h("div", { class: "cover__backdrop", "aria-hidden": "true" }, lines);
  // The release case when the library has it, otherwise the first case with something to show.
  const playable = (cases ?? []).filter(item => item.exhibits.length > 0);
  const featured = playable.find(item => item.id === "release-fork") ?? playable[0];
  const card = featured ? splitCard(featured, locale, copy) : null;
  const element = h("section", { class: "page-width cover", "aria-labelledby": "cover-title" },
    backdrop,
    h("div", { class: "cover__text" },
      h("h1", { id: "cover-title" }, copy("heroTitle"), " ", h("span", { class: "cover__accent" }, copy("heroAccent"))),
      h("a", { class: "cover__enter", href: "#/docket" },
        copy("enter"), h("span", { class: "cover__enter-icon", "aria-hidden": "true" }, "→"))),
    card?.element);
  const stop = startBackdrop(backdrop, lines);
  return { element, dispose() { stop(); card?.dispose(); } };
}
