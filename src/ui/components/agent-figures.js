import { shape } from "./evidence-graph.js";

/* The figures on the Agent web page. An AI site is a small robot with its own sign on the chest, the visitor is a
   person, and a question or an answer is a round token that travels between them. styles.css colours them with the
   evidence graph's rule: hollow for a site that passes on what it heard, red for the source it leads back to. */

const CALENDAR = [
  ["rect", { x: 4, y: 5.5, width: 16, height: 14.5, rx: 2.5 }],
  ["path", { d: "M4 10.5H20M8.5 3.5V7M15.5 3.5V7M9 15.4L11.3 17.4L15.2 13.4" }],
];
const CLOCK = [["circle", { cx: 12, cy: 12, r: 9 }], ["path", { d: "M12 6.8V12L15.6 14.2" }]];
const GLOBE = [
  ["circle", { cx: 12, cy: 12, r: 9 }],
  ["path", { d: "M3 12H21M12 3Q17.4 12 12 21M12 3Q6.6 12 12 21" }],
];
const LINES = [["path", { d: "M5 7H19M5 12H19M5 17H13" }]];
const MEDAL = [["circle", { cx: 12, cy: 9, r: 5.6 }], ["path", { d: "M8.6 13.6L7 21L12 18.4L17 21L15.4 13.6" }]];
const SCALES = [["path", { d: "M12 4V20M8 20H16M4.5 7.5H19.5M4.5 7.5L2 14H7ZM19.5 7.5L17 14H22Z" }]];
const SHIELD = [["path", { d: "M12 3L20 6V12Q20 18 12 21Q4 18 4 12V6ZM8.6 12L11.2 14.6L15.6 9.8" }]];
const WARNING = [["path", { d: "M12 4L21.5 20H2.5ZM12 10.4V14.4M12 17.2V17.3" }]];

/* What the best-known sites do, as this page's own drawings rather than their logos. A site without one wears its
   initial. The keys are the sites' ids in data/agent-web.json. */
const SIGNS = {
  "agent-atlas": GLOBE,
  "agent-customs": SHIELD,
  "bounty-desk": MEDAL,
  "deadline-desk": CALENDAR,
  "memory-court": SCALES,
  "plainly-agentic-edition": LINES,
  recalldesk: WARNING,
  recalled: WARNING,
  "spare-hours": CLOCK,
};

const initial = name => (name.match(/[\p{L}\p{N}]/u)?.[0] ?? "?").toUpperCase();

function group(className, shapes, attributes = {}) {
  const node = shape("g", { class: className, ...attributes });
  node.append(...shapes.map(([tag, options]) => shape(tag, options)));
  return node;
}

/**
 * A robot for the agent site `node`, or an unnamed one with a question mark when there is none. Its antenna's tip is
 * 66 above (x, y) and its feet are 60 below, at scale 1. `small` leaves out the sign, too small to read there.
 */
export function robot(node, { x, y, scale = 1, role = "", small = false }) {
  const body = group("web-robot__body", [
    ["path", { d: "M0 -50V-60", class: "web-robot__wire" }],
    ["circle", { cx: 0, cy: -64, r: 6, class: "web-robot__tip" }],
    ["rect", { x: -53, y: 9, width: 14, height: 30, rx: 7, class: "web-robot__shell" }],
    ["rect", { x: 39, y: 9, width: 14, height: 30, rx: 7, class: "web-robot__shell" }],
    ["rect", { x: -35, y: -52, width: 70, height: 48, rx: 17, class: "web-robot__shell" }],
    ["rect", { x: -43, y: 0, width: 86, height: 60, rx: 18, class: "web-robot__shell" }],
    ["circle", { cx: -14, cy: -28, r: 6, class: "web-robot__eye" }],
    ["circle", { cx: 14, cy: -28, r: 6, class: "web-robot__eye" }],
  ]);
  if (!small) {
    body.append(shape("circle", { cx: 0, cy: 30, r: 22, class: "web-robot__plate" }));
    const sign = node && Object.hasOwn(SIGNS, node.id) ? SIGNS[node.id] : null;
    if (sign) {
      body.append(group("web-robot__sign", sign, { transform: "translate(0 30) scale(1.3) translate(-12 -12)" }));
    } else {
      const letter = shape("text", { x: 0, y: 31, class: "web-robot__initial" });
      letter.textContent = node ? initial(node.name) : "?";
      body.append(letter);
    }
  }
  const figure = shape("g", {
    class: ("web-robot " + (role && "web-robot--" + role)).trim(), transform: `translate(${x} ${y}) scale(${scale})`,
  });
  figure.append(body);
  return { figure, body };
}

/** The visitor: a head and shoulders around (x, y). */
export function person(x, y) {
  return group("web-person", [
    ["circle", { cx: 0, cy: -18, r: 15 }],
    ["path", { d: "M-30 27Q-30 2 0 2Q30 2 30 27Q30 32 25 32H-25Q-30 32 -30 27Z" }],
  ], { transform: `translate(${x} ${y})` });
}

const TOKENS = {
  ask: [["path", { d: "M-5.4 -4.6Q-5.4 -9.8 0.2 -9.8Q5.8 -9.8 5.8 -5Q5.8 -1.6 2.2 0.2Q0 1.4 0 4M0 9.4V9.5" }]],
  answer: [["path", { d: "M-8 0.6L-2.4 6.6L8.4 -5.8" }]],
  none: [["path", { d: "M-6 -6L6 6M6 -6L-6 6" }]],
};

/** A round token: "ask" is a question, "answer" a tick, and "none" a cross where no link was found. */
export function token(kind, attributes = {}) {
  const node = group("web-token web-token--" + kind, [["circle", { cx: 0, cy: 0, r: 20 }]]);
  node.append(...TOKENS[kind].map(([tag, options]) => shape(tag, options)));
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  return node;
}

// A robot's head alone, for a drawing the size of a word.
function head(x, y, role = "") {
  return group(("web-robot " + (role && "web-robot--" + role)).trim(), [
    ["path", { d: "M0 -7V-10.5", class: "web-robot__wire" }],
    ["circle", { cx: 0, cy: -12, r: 1.9, class: "web-robot__tip" }],
    ["rect", { x: -10, y: -7.5, width: 20, height: 15, rx: 5.4, class: "web-robot__shell" }],
    ["circle", { cx: -3.9, cy: 0, r: 1.8, class: "web-robot__eye" }],
    ["circle", { cx: 3.9, cy: 0, r: 1.8, class: "web-robot__eye" }],
  ], { transform: `translate(${x} ${y})` });
}

const RELATIONS = {
  asks: () => [
    shape("path", { d: "M14 14Q33 -7 53 13M47.6 9.8L53 13.4L55.4 7.4", class: "web-relation__link" }),
    head(14, 30, "heard"), head(54, 30, "source"),
  ],
  shared: () => [
    shape("path", { d: "M12 18Q12 11 20 11M56 18Q56 11 48 11", class: "web-relation__link" }),
    head(12, 32, "heard"), head(56, 32, "heard"), head(34, 14, "source"),
  ],
  none: () => [
    shape("path", { d: "M30 26L38 34M38 26L30 34", class: "web-relation__cross" }),
    head(14, 30), head(54, 30),
  ],
};

/** How two sites are linked, drawn small: "asks", "shared" or "none". */
export function relationMark(kind) {
  const svg = shape("svg", { viewBox: "0 0 68 42", class: "web-relation", "aria-hidden": "true", focusable: "false" });
  svg.append(...RELATIONS[kind]());
  return svg;
}
