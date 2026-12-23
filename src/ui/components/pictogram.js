import { ERROR_LABEL } from "../../engine/index.js";
import { shape } from "../dom.js";

/* One small drawing for each kind of misjudgment. Most use the evidence graph's own marks: a filled dot for a report
   the court can trust, a hollow dot for one heard from someone else, an arc for "repeats", a slash for "withdrawn"
   and a dashed ring for "not established". An echo is a source with sound waves and a stale value is a clock. Each
   drawing takes the colour of the text around it, so an error chip draws it in red. The failure zoo shows the same
   drawings from docs/images/errors/: after changing one here, run node scripts/draw-pictograms.mjs. */

export const DRAWINGS = {
  // One source, heard again and again.
  [ERROR_LABEL.ECHO]: [
    ["circle", { cx: 7, cy: 7, r: 2.8, class: "pictogram__solid" }],
    ["path", { d: "M10.5 2.8A5.5 5.5 0 0 1 10.5 11.2M14.3 0.9A9.5 9.5 0 0 1 14.3 13.1M18.7 0.3A13.5 13.5 0 0 1 18.7 13.7" }],
  ],
  // A report heard from a source nobody can name.
  [ERROR_LABEL.RUMOR]: [
    ["path", { d: "M17.6 7.6Q14 1.6 9.8 4.2", class: "pictogram__dashed" }],
    ["path", { d: "M3 4.6Q3 2 5.6 2Q8.2 2 8.2 4.6Q8.2 6.4 6 7.2Q5.4 7.5 5.4 8.8" }],
    ["circle", { cx: 5.4, cy: 11.6, r: 1, class: "pictogram__solid" }],
    ["circle", { cx: 19.5, cy: 10, r: 2.6, class: "pictogram__hollow" }],
  ],
  // A report that points back to its own author.
  [ERROR_LABEL.SELF]: [
    ["path", { d: "M10.4 7.3C13.5 1.8 21 2.4 20.2 7.6C19.6 11.6 15.2 12.4 11.4 10.6M13.6 9.2L11.4 10.6L12.4 12.9" }],
    ["circle", { cx: 7.6, cy: 9, r: 2.8, class: "pictogram__solid" }],
  ],
  // A source struck out, and a report that still leans on it.
  [ERROR_LABEL.RETRACTION]: [
    ["path", { d: "M18 10Q12 3 6 10" }],
    ["circle", { cx: 6, cy: 10, r: 2.6, class: "pictogram__hollow" }],
    ["path", { d: "M2.6 13.4L9.4 6.6" }],
    ["circle", { cx: 18, cy: 10, r: 2.7, class: "pictogram__solid" }],
  ],
  // Two reports that disagree.
  [ERROR_LABEL.CONFLICT]: [
    ["circle", { cx: 4.5, cy: 8, r: 2.7, class: "pictogram__solid" }],
    ["path", { d: "M9.5 6.3H14.5M9.5 9.7H14.5M13.2 4.2L10.8 11.8" }],
    ["circle", { cx: 19.5, cy: 8, r: 2.7, class: "pictogram__solid" }],
  ],
  // A clock: the value is out of date.
  [ERROR_LABEL.STALE]: [
    ["circle", { cx: 12, cy: 7.5, r: 5.6 }],
    ["path", { d: "M12 4.4V7.5L14.4 9" }],
  ],
  // A solid report kept in a dashed ring, the court's mark for "not yet established".
  [ERROR_LABEL.SKEPTICAL]: [
    ["circle", { cx: 12, cy: 7, r: 5.8, class: "pictogram__dashed" }],
    ["circle", { cx: 12, cy: 7, r: 2.8, class: "pictogram__solid" }],
  ],
  [ERROR_LABEL.OTHER]: [
    ["circle", { cx: 6, cy: 8, r: 1.6, class: "pictogram__solid" }],
    ["circle", { cx: 12, cy: 8, r: 1.6, class: "pictogram__solid" }],
    ["circle", { cx: 18, cy: 8, r: 1.6, class: "pictogram__solid" }],
  ],
};

/** The drawing for an error label, as an svg element that screen readers skip; the text next to it names it. */
export function pictogram(label) {
  const svg = shape("svg", { viewBox: "0 0 24 14", class: "pictogram", "aria-hidden": "true", focusable: "false" });
  for (const [tag, attributes] of DRAWINGS[label] ?? DRAWINGS[ERROR_LABEL.OTHER]) svg.append(shape(tag, attributes));
  return svg;
}
