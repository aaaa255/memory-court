import { shape } from "../dom.js";

/* The site's small cast, drawn in one ink with one accent: people, robots for AIs, a page for a record, a badge with
   an initial for a source that is only named, and the clerk, a robot in a judge's wig. styles.css colours them by role:
   a red shirt marks a source, a white one a voice that passes on what it heard, and a dashed grey figure stands for
   what nobody has said yet. */

const SHELL = { class: "fig__shell" };
const SKIN = { class: "fig__skin" };
const HAIR = { class: "fig__hair" };
const EYE = { class: "fig__eye" };
const LINE = { class: "fig__line" };

const path = (d, part) => ["path", { d, ...part }];
const circle = (cx, cy, r, part) => ["circle", { cx, cy, r, ...part }];
const rect = (x, y, width, height, rx, part) => ["rect", { x, y, width, height, rx, ...part }];

// Each person's hair, behind the head and in front of it. The voices of one claim take turns, so no two look alike
// until there are more than these.
const HAIR_STYLES = [
  // A bun.
  [[], [circle(32, 6.6, 5.4, HAIR), path("M16.4 26.4C15.6 13 25 9.6 32 9.6C39 9.6 48.4 13 47.6 26.4C44 19 38 17 32 17C26 17 20 19 16.4 26.4Z", HAIR)]],
  // Glasses under short hair.
  [[], [
    path("M17.6 21.6C17.4 7.4 46.6 7.4 46.4 21.6C40.4 15.4 23.6 15.4 17.6 21.6Z", HAIR),
    ["circle", { cx: 25.6, cy: 27.6, r: 5, class: "fig__line" }], ["circle", { cx: 38.4, cy: 27.6, r: 5, class: "fig__line" }], path("M30.6 27H33.4", LINE),
  ]],
  // Long hair.
  [[path("M13.6 49C8.6 21 17 7.6 32 7.6C47 7.6 55.4 21 50.4 49Z", HAIR)], [path("M17.4 26C18.6 14.4 28 12.2 33.4 17C37 13 45.6 15.6 46.6 26C42 21.8 37 21.2 33.4 19.4C28.6 21.6 22 21.6 17.4 26Z", HAIR)]],
  // Short, parted hair.
  [[], [path("M16.4 27.6C12.6 11.4 24 7.4 33 7.8C46 8.4 51.6 16 47.8 27.6C45.6 21.6 41.4 18.2 35.6 19C29.6 19.8 24.6 16.6 21 20C18.4 22.4 17.4 24.6 16.4 27.6Z", HAIR)]],
  // Curls.
  [[circle(16.8, 23, 7, HAIR), circle(21, 14.4, 7.2, HAIR), circle(31.4, 10, 7.6, HAIR), circle(42, 13.6, 7.2, HAIR), circle(47.2, 22.6, 7, HAIR)],
    [path("M18.6 21.6C23 15.8 41 15.8 45.4 21.6C40.6 19.6 23.4 19.6 18.6 21.6Z", HAIR)]],
  // A cap.
  [[], [path("M16.6 22.6C16.6 11.4 24.4 7.8 32 7.8C39.8 7.8 47.4 11.4 47.4 22.6Z", HAIR), path("M42 18.8H56Q58 18.8 57.2 20.8Q56.4 22.6 54 22.6H42Z", HAIR)]],
];

const eyes = (x1, x2, y, r) => ["g", { class: "fig__eyes" }, [circle(x1, y, r, EYE), circle(x2, y, r, EYE)]];

function person(look) {
  const [behind, front] = HAIR_STYLES[look % HAIR_STYLES.length];
  return [
    ...behind, path("M8.6 63Q8.6 44.4 32 44.4Q55.4 44.4 55.4 63Z", SHELL), circle(32, 27, 15.6, SKIN),
    eyes(25.6, 38.4, 27.6, 2.1), path("M28.2 34.2Q32 37 35.8 34.2", LINE), ...front,
  ];
}

const BODY = path("M13 63Q13 49.4 25 49.4H39Q51 49.4 51 63Z", SHELL);
const EARS = [rect(5.4, 23.6, 8, 12.6, 3.4, SHELL), rect(50.6, 23.6, 8, 12.6, 3.4, SHELL)];
const HEAD = rect(11, 13.8, 42, 31.4, 11.6, SKIN);
const ANTENNA = [path("M32 13.8V8.8", { class: "fig__wire" }), circle(32, 6, 3.3, { class: "fig__tip" })];
const ROBOTS = [
  [...ANTENNA, ...EARS, BODY, HEAD, eyes(24, 40, 28.4, 3.4), path("M27 37.6H37", LINE)],
  // A visor, and two antennas.
  [path("M22 14L18.6 8.4M42 14L45.4 8.4", { class: "fig__wire" }), circle(17.4, 6, 2.9, { class: "fig__tip" }), circle(46.6, 6, 2.9, { class: "fig__tip" }),
    ...EARS, BODY, HEAD, rect(17, 21.6, 30, 11.6, 5.8, { class: "fig__visor" }), eyes(25.6, 38.4, 27.4, 2.3), path("M28 39Q32 41.4 36 39", LINE)],
  // A smile, and a dome.
  [...ANTENNA, ...EARS, BODY, path("M11 33.6C11 19 19 13.8 32 13.8C45 13.8 53 19 53 33.6C53 42 48.4 45.2 41.4 45.2H22.6C15.6 45.2 11 42 11 33.6Z", SKIN),
    eyes(23.4, 40.6, 29.4, 3), path("M27 37Q32 41 37 37", LINE)],
];

const JUDGES = {
  plain: [eyes(24.8, 39.2, 31, 3), path("M28 39.4H36", LINE)],
  // Wide eyes and an open mouth: takes in whatever it hears.
  gullible: [circle(24.4, 29.6, 5.6, SKIN), circle(39.6, 29.6, 5.6, SKIN), eyes(25.4, 40.6, 28.4, 2.3), circle(32, 40.2, 2.7, EYE)],
  // Looks to the end of the row, where the newest report is.
  latest: [eyes(30.6, 44, 30.6, 3), path("M35.4 39.2H42.4M26.6 24.8L33 23.6M40.4 23.6L46.4 24.8", LINE)],
  // Round glasses, for counting.
  headcount: [["circle", { cx: 24.2, cy: 30.6, r: 6.2, ...LINE }], ["circle", { cx: 39.8, cy: 30.6, r: 6.2, ...LINE }], path("M30.4 30.6H33.6", LINE), eyes(24.2, 39.8, 30.6, 2.2), path("M27.4 41H36.6", LINE)],
  // A magnifying glass, for following a claim to its source.
  provenance: [eyes(23.6, 40.4, 30.6, 3), ["circle", { cx: 40.4, cy: 30.6, r: 8.2, class: "fig__lens" }], path("M46.4 36.6L53.4 43.8", { class: "fig__lens" }), path("M25.4 39Q28.8 41.6 32.2 39.4", LINE)],
};

const FIGURES = {
  person,
  ai: look => ROBOTS[look % ROBOTS.length],
  record: () => [
    path("M17 4.6H39.6L51.4 16.4V56Q51.4 60.4 47 60.4H17Q12.6 60.4 12.6 56V9Q12.6 4.6 17 4.6Z", SHELL), path("M39.6 4.6V16.4H51.4", { class: "fig__wire" }),
    eyes(25, 39, 28, 2.3), path("M28.2 34Q32 37 35.8 34M21.6 44.4H42.4M21.6 51.6H35", LINE),
  ],
  else: () => [circle(32, 33, 25.6, SHELL)],
  // A judge wears a black robe and a longer wig than the clerk. The face shows what each one goes by.
  judge: look => [
    ...[[8.4, 56], [55.6, 56], [8, 45.4], [56, 45.4], [7.4, 34], [56.6, 34], [10.6, 22.4], [53.4, 22.4], [20.2, 13.2], [43.8, 13.2], [32, 9.6]].map(([x, y]) => circle(x, y, 6.8, SKIN)),
    path("M12 63Q12 51 25 51H39Q52 51 52 63Z", SHELL), path("M27.4 51H36.6L39.4 61.4H33.4L32 56L30.6 61.4H24.6Z", SKIN),
    rect(14, 17.4, 36, 29.4, 10.6, SKIN), ...(JUDGES[look] ?? JUDGES.plain),
  ],
  ghost: () => [path("M8.6 63Q8.6 44.4 32 44.4Q55.4 44.4 55.4 63Z", SHELL), circle(32, 27, 15.6, SKIN)],
  // The curls of the wig sit behind the clerk's head and shoulders.
  clerk: () => [
    ...[[10.6, 45], [53.4, 45], [8.8, 33.6], [55.2, 33.6], [11.4, 21.8], [52.6, 21.8], [20.4, 12.6], [43.6, 12.6], [32, 9.2]].map(([x, y]) => circle(x, y, 7, SKIN)),
    path("M13 63Q13 51.4 25 51.4H39Q51 51.4 51 63Z", SHELL), rect(14, 16.8, 36, 29.8, 10.6, SKIN),
    eyes(24.8, 39.2, 30.6, 3), path("M28 38.6Q32 41.4 36 38.6", LINE), path("M26.4 51.4L32 59.4L37.6 51.4Z", { class: "fig__accent" }),
  ],
};

function draw([tag, attributes, children = []]) {
  const node = shape(tag, attributes);
  node.append(...children.map(draw));
  return node;
}

// A source that is only named gets a page when its name says it is something to read, and otherwise its initial.
const WRITTEN = /\b(web|page|site|website|news|paper|article|post|blog|report|email|mail|app|feed|channel|document|notice|sign|poster|calendar)s?\b|^\S+\.[a-z]{2,}$|网页|网站|页面|官网|新闻|文章|报道|帖|公众号|邮件|公告|通知|海报|文件/iu;
export const sourceKind = name => (WRITTEN.test(name) ? "record" : "else");

const initial = name => (name.match(/[\p{L}\p{N}]/u)?.[0] ?? "?").toUpperCase();

/**
 * One figure: a "person", an "ai", a "record", "else" with the initial of its `name`, the "ghost" of someone who is
 * not known yet, the "clerk", or a "judge". `role` is "source", "heard" or "unknown", and `look` picks between people,
 * or robots, of the same kind; a judge's look is its id.
 */
export function figure(kind, { role = "heard", look = 0, name = "" } = {}) {
  const svg = shape("svg", { viewBox: "0 0 64 64", class: `fig fig--${role} fig--is-${kind}`, "aria-hidden": "true", focusable: "false" });
  svg.append(...FIGURES[kind](look).map(draw));
  if (kind === "else" || kind === "ghost") {
    const letter = shape("text", { x: 32, y: kind === "else" ? 34 : 27.6, class: "fig__letter" + (kind === "ghost" ? " fig__letter--small" : "") });
    letter.textContent = kind === "else" ? initial(name) : "?";
    svg.append(letter);
  }
  return svg;
}

// A robot's head alone, for a drawing the size of a word.
const head = (x, y, role = "heard") => ["g", { class: "fig--" + role, transform: `translate(${x} ${y})` }, [
  path("M0 -7.5V-11", { class: "fig__wire" }), circle(0, -12.6, 2, { class: "fig__tip" }), rect(-10.5, -7.5, 21, 15.5, 5.6, SHELL),
  circle(-4, .2, 1.9, EYE), circle(4, .2, 1.9, EYE),
]];
const RELATIONS = {
  asks: () => [head(13, 28), head(55, 28, "source"), path("M27.5 28H39.5M35.5 23.6L40 28L35.5 32.4", { class: "relation__line" })],
  shared: () => [head(12, 32), head(56, 32), head(34, 15.5, "source"), path("M12 18.5Q12 13 20 13M56 18.5Q56 13 48 13", { class: "relation__line" })],
  none: () => [head(13, 28), head(55, 28), path("M30.5 24.5L37.5 31.5M37.5 24.5L30.5 31.5", { class: "relation__cross" })],
};

/** How two sites are linked, drawn small: one "asks" the other, a "shared" source, or "none". */
export function relationMark(kind) {
  const svg = shape("svg", { viewBox: "0 0 68 42", class: "relation", "aria-hidden": "true", focusable: "false" });
  svg.append(...RELATIONS[kind]().map(draw));
  return svg;
}
