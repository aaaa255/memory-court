// Draws pictures for the docs from the interface's own parts: one for each kind of misjudgment, for the failure zoo, and
// the README's three scenes. It also draws the browser tab's icon. Run it after changing a drawing in
// src/ui/components/pictogram.js or figures.js. With --check it changes nothing and fails if a file is missing or out of
// date, which the tests use.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { figure } from "../src/ui/components/figures.js";
import { DRAWINGS } from "../src/ui/components/pictogram.js";
import { shape } from "../src/ui/dom.js";

// The colours of src/ui/styles.css.
const INK = "#1C1916";
const RED = "#D2351C";
const PAPER = "#FFFFFF";
const LINE = "#E6E1D7";

/** Enough of an SVG element to draw one and write it down. */
class SvgElement {
  constructor(tag) {
    this.tag = tag;
    this.attributes = {};
    this.children = [];
    this.textContent = "";
  }

  setAttribute(name, value) {
    this.attributes[name] = value;
  }

  append(...children) {
    this.children.push(...children);
  }

  write(indent) {
    const attributes = Object.entries(this.attributes).map(([name, value]) => ` ${name}="${value}"`).join("");
    const inside = this.children.map(child => child.write(indent + "  ")).join("");
    if (!inside && !this.textContent) return `${indent}<${this.tag}${attributes}/>\n`;
    return this.textContent ? `${indent}<${this.tag}${attributes}>${this.textContent}</${this.tag}>\n`
      : `${indent}<${this.tag}${attributes}>\n${inside}${indent}</${this.tag}>\n`;
  }
}
globalThis.document = { createElementNS: (namespace, tag) => new SvgElement(tag) };

function svg(attributes, ...children) {
  const element = shape("svg", { xmlns: "http://www.w3.org/2000/svg", ...attributes });
  element.append(...children);
  return element.write("");
}

const MARKS = {
  pictogram__solid: { fill: RED, stroke: "none" },
  pictogram__hollow: { fill: PAPER },
  pictogram__dashed: { "stroke-dasharray": "2 1.7" },
};
const pictogram = shapes => svg({
  viewBox: "-1 -1 26 16", width: 52, height: 32, fill: "none", stroke: RED, "stroke-width": 1.5, "stroke-linecap": "round", "stroke-linejoin": "round",
}, ...shapes.map(([tag, { class: name, ...attributes }]) => shape(tag, { ...attributes, ...MARKS[name] })));

// How the parts of a figure look, as styles.css has it for the page.
const PARTS = {
  fig__shell: role => ({ fill: role === "source" ? RED : PAPER, stroke: INK, "stroke-width": 2.6 }),
  fig__skin: () => ({ fill: PAPER, stroke: INK, "stroke-width": 2.6 }),
  fig__wire: () => ({ fill: "none", stroke: INK, "stroke-width": 2.6 }),
  fig__line: () => ({ fill: "none", stroke: INK, "stroke-width": 2.1 }),
  fig__hair: () => ({ fill: INK }),
  fig__tip: () => ({ fill: INK }),
  fig__eye: () => ({ fill: INK }),
  fig__accent: () => ({ fill: RED }),
};

/** A figure of the page, `size` wide with its feet on `y`, painted without a style sheet. */
function cast(kind, look, role, x, y, size, more = {}) {
  const paint = element => {
    const { class: name, ...attributes } = element.attributes;
    const copy = shape(element.tag, { ...attributes, ...PARTS[name]?.(role) });
    copy.append(...element.children.map(paint));
    return copy;
  };
  const group = shape("g", { transform: `translate(${x - size / 2} ${y - size}) scale(${+(size / 64).toFixed(3)})`, "stroke-linecap": "round", "stroke-linejoin": "round", ...more });
  group.append(...figure(kind, { look, role }).children.map(paint));
  return group;
}

const pen = { fill: "none", "stroke-linecap": "round", "stroke-linejoin": "round" };
const arc = (from, to, y, deep, more) => shape("path", { d: `M${from} ${y}Q${(from + to) / 2} ${y + deep} ${to} ${y}`, stroke: RED, "stroke-width": 2.4, ...pen, ...more });
const scene = (...children) => svg({ viewBox: "0 0 240 132", width: 240, height: 132 },
  shape("rect", { x: 1, y: 1, width: 238, height: 130, rx: 16, fill: PAPER, stroke: LINE, "stroke-width": 2 }), ...children);
const dotted = { stroke: INK, "stroke-opacity": .42, "stroke-dasharray": ".1 5.5" };

const files = {
  ...Object.fromEntries(Object.entries(DRAWINGS).map(([label, shapes]) => [`docs/images/errors/${label}.svg`, pictogram(shapes)])),
  // Three who repeat what one of them saw.
  "docs/images/why-echo.svg": scene(arc(94, 38, 82, 34), arc(148, 38, 82, 56), arc(202, 38, 82, 78),
    cast("person", 0, "source", 38, 76, 46), cast("person", 1, "heard", 94, 76, 46), cast("person", 2, "heard", 148, 76, 46), cast("ai", 0, "heard", 202, 76, 46)),
  // An agent that vouches for its own work.
  "docs/images/why-self-report.svg": scene(cast("ai", 0, "heard", 86, 106, 74),
    shape("path", { d: "M140 22H188Q196 22 196 30V54Q196 62 188 62H156L140 72L144 62H140Q132 62 132 54V30Q132 22 140 22Z", fill: INK }),
    shape("path", { d: "M151 42.6L160.4 52L178 33", stroke: PAPER, "stroke-width": 4.4, ...pen }),
    shape("path", { d: "M176 74Q172 98 134 96M143 88L133 96L142.4 104", stroke: INK, "stroke-width": 2.6, ...pen })),
  // A record taken back, and what rested on it.
  "docs/images/why-retraction.svg": scene(arc(94, 38, 82, 34, dotted), arc(148, 38, 82, 56, dotted), arc(202, 38, 82, 78, { stroke: INK }),
    cast("record", 0, "heard", 38, 76, 46), shape("path", { d: "M15 78L61 28", stroke: RED, "stroke-width": 3.4, ...pen }),
    cast("person", 1, "heard", 94, 76, 46, { opacity: .42 }), cast("person", 2, "heard", 148, 76, 46, { opacity: .42 }), cast("record", 0, "heard", 202, 76, 46),
    shape("circle", { cx: 221, cy: 70, r: 9, fill: INK, stroke: PAPER, "stroke-width": 2 }), shape("path", { d: "M217.6 66.6L224.4 73.4M224.4 66.6L217.6 73.4", stroke: PAPER, "stroke-width": 2, ...pen })),
  // A robot in the red of a source, simple enough for sixteen pixels.
  "src/ui/assets/icon.svg": svg({ viewBox: "0 0 32 32" },
    shape("path", { d: "M16 9V5.6", stroke: INK, "stroke-width": 2.6, ...pen }), shape("circle", { cx: 16, cy: 3.6, r: 2.6, fill: INK }),
    shape("rect", { x: 2.4, y: 8.6, width: 27.2, height: 21, rx: 7.4, fill: RED, stroke: INK, "stroke-width": 2.6 }),
    shape("circle", { cx: 10.8, cy: 18.6, r: 2.7, fill: PAPER }), shape("circle", { cx: 21.2, cy: 18.6, r: 2.7, fill: PAPER })),
};

const root = new URL("../", import.meta.url);
const check = process.argv.includes("--check");
const stale = [];
for (const [path, text] of Object.entries(files)) {
  const file = new URL(path, root);
  const current = await readFile(file, "utf8").catch(() => null);
  if (current?.replaceAll("\r\n", "\n") === text) continue;
  stale.push(path);
  if (check) continue;
  await mkdir(new URL(".", file), { recursive: true });
  await writeFile(file, text);
}
if (check && stale.length) {
  console.error("Out of date: " + stale.join(", ") + ". Run node scripts/draw-pictograms.mjs");
  process.exitCode = 1;
} else {
  console.log(check ? "Drawings are up to date." : "Wrote " + stale.length + " drawing(s).");
}
