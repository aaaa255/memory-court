// Draws the interface's picture for each kind of misjudgment into docs/images/errors/, where the failure zoo shows
// it. Run it after changing a drawing in src/ui/components/pictogram.js. With --check it changes nothing and fails if
// a file is missing or out of date, which the tests use.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { DRAWINGS } from "../src/ui/components/pictogram.js";

const BRICK = "#A23B2A";
const CLASSES = {
  pictogram__solid: { fill: BRICK, stroke: "none" },
  pictogram__hollow: { fill: "#FFFCF5" },
  pictogram__dashed: { "stroke-dasharray": "2 1.7" },
};

function drawing(shapes) {
  const lines = shapes.map(([tag, { class: name, ...attributes }]) => "  <" + tag
    + Object.entries({ ...attributes, ...CLASSES[name] }).map(([key, value]) => " " + key + "=\"" + value + "\"").join("")
    + "/>");
  return [
    "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"-1 -1 26 16\" width=\"52\" height=\"32\" fill=\"none\""
      + " stroke=\"" + BRICK + "\" stroke-width=\"1.5\" stroke-linecap=\"round\" stroke-linejoin=\"round\">",
    ...lines,
    "</svg>",
    "",
  ].join("\n");
}

const folder = new URL("../docs/images/errors/", import.meta.url);
const check = process.argv.includes("--check");
const stale = [];
if (!check) await mkdir(folder, { recursive: true });
for (const [label, shapes] of Object.entries(DRAWINGS)) {
  const file = new URL(label + ".svg", folder);
  const text = drawing(shapes);
  const current = await readFile(file, "utf8").catch(() => null);
  if (current?.replaceAll("\r\n", "\n") === text) continue;
  stale.push("docs/images/errors/" + label + ".svg");
  if (!check) await writeFile(file, text);
}
if (check && stale.length) {
  console.error("Out of date: " + stale.join(", ") + ". Run node scripts/draw-pictograms.mjs");
  process.exitCode = 1;
} else {
  console.log(check ? "Drawings are up to date." : "Wrote " + stale.length + " drawing(s).");
}
