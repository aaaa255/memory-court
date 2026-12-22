import { button, h } from "../dom.js";
import { person, robot, token } from "./agent-figures.js";
import { shape } from "./evidence-graph.js";

/* Why two AI sites that agree can be one source, played as a short scene. The visitor asks two sites (step 1) and both
   give the same answer (2). Then a red line shows where an answer can come from (3): one site asks the other, or both
   ask a third. Last, the court counts (4). Each step keeps the marks of the one before, so the last frame tells the
   whole story by itself. It is also all that a visitor who prefers less motion sees. */

const WIDTH = 640;
const HEIGHT = 420;
const LAST = 4;
// How long the scene waits before each step. After a new pick the visitor knows the question, so it starts at step 3.
const WHOLE = { first: 1, waits: { 1: 500, 2: 1700, 3: 2300, 4: 2600 } };
const QUICK = { first: 3, waits: { 3: 550, 4: 2300 } };
const FLIGHT_MS = 850;

const SITE = { y: 172, left: 150, right: WIDTH - 150 };
const YOU = { x: WIDTH / 2, y: 350 };
const THIRD = { x: WIDTH / 2, y: 64, scale: 0.62 };
const BETWEEN = 0.42;
// Two sites between on the short way up to a third one: smaller, and without their names.
const CROWDED = 0.3;

/* Curves are cubic Béziers, each four [x, y] points, drawn for a site on the left and mirrored for one on the right.
   ACROSS runs from one site's antenna over to the other's, UP to a third site between them, and DOWN to the visitor. */
const ACROSS = [[SITE.left, 104], [176, 8], [464, 8], [SITE.right, 95]];
const UP = [[SITE.left, 104], [150, 58], [214, 46], [280, 66]];
const DOWN = [[SITE.left, 236], [SITE.left, 330], [180, 350], [262, 350]];

const mirror = curve => curve.map(([x, y]) => [WIDTH - x, y]);
const reverse = curve => [...curve].reverse();
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

/** The point at `t`, 0 to 1, and the two halves of the curve there. */
function split([a, b, c, d], t) {
  const [ab, bc, cd] = [mix(a, b, t), mix(b, c, t), mix(c, d, t)];
  const [abc, bcd] = [mix(ab, bc, t), mix(bc, cd, t)];
  const point = mix(abc, bcd, t);
  return { point, before: [a, ab, abc, point], after: [point, bcd, cd, d] };
}

const part = (curve, from, to) => split(split(curve, to).before, from / to).after;
const pathData = ([start, ...rest]) => "M" + start.join(" ") + "C" + rest.map(point => point.join(" ")).join(" ");

/**
 * The hops of a route with `count` links along `curve`, each its own curve, and the places of the sites between them.
 * `room` is how much of the curve, 0 to 1, stays clear on each side of a site between.
 */
function route(curve, count, room) {
  const hops = [];
  const stops = [];
  for (let index = 0; index < count; index++) {
    const from = index / count + (index > 0 ? room : 0);
    const to = (index + 1) / count - (index < count - 1 ? room : 0);
    hops.push(part(curve, from, to));
    if (index > 0) stops.push(split(curve, index / count).point);
  }
  return { hops, stops };
}

/**
 * Where a link from connection() is drawn, with site `a` on the left: `routes`, each the hops from a site that asks to
 * the source, `third` when both ask another site, `between` for the sites a route passes through, `crowded` when there
 * is no room to name one of those, and which of the two is `heard` or `source`.
 */
export function sceneLayout(link, a) {
  const layout = { routes: [], third: null, between: [], roles: { left: "", right: "" } };
  const add = (path, curve, room) => {
    const { hops, stops } = route(curve, path.length - 1, room);
    layout.routes.push(hops);
    const crowded = Boolean(layout.third) && stops.length > 1;
    stops.forEach(([x, y], index) => layout.between.push({ id: path[index + 1], x, y, crowded }));
  };
  if (link?.kind === "asks") {
    const fromLeft = link.path[0] === a;
    add(link.path, fromLeft ? ACROSS : mirror(ACROSS), 0.08);
    layout.roles = fromLeft ? { left: "heard", right: "source" } : { left: "source", right: "heard" };
  } else if (link?.kind === "mutual") {
    // One line, asked along both ways: either site may be the source.
    layout.routes.push([ACROSS], [mirror(ACROSS)]);
  } else if (link?.kind === "shared") {
    layout.third = link.via;
    layout.roles = { left: "heard", right: "heard" };
    add(link.left, UP, link.left.length > 3 ? 0.12 : 0.17);
    add(link.right, mirror(UP), link.right.length > 3 ? 0.12 : 0.17);
  }
  return layout;
}

// The arrowhead at the end of a hop, turned the way the line arrives.
function arrow(curve) {
  const [from, [x, y]] = curve.slice(-2);
  const turn = Math.atan2(y - from[1], x - from[0]) * 180 / Math.PI;
  return shape("path", {
    d: "M-12 -7.5L0 0L-12 7.5", class: "web-hop__arrow web-later", transform: `translate(${x} ${y}) rotate(${turn.toFixed(1)})`,
  });
}

const icon = {
  replay: "M5.2 9.4A7 7 0 1 1 5 13.2M5.2 4.6V9.6H10.2",
  skip: "M5 5.5L12 12L5 18.5ZM12 5.5L19 12L12 18.5ZM20.2 5.5V18.5",
};

/**
 * The scene. `pickers` are the two controls that name the sites, shown under their robots, and `motion` says whether to
 * play it or only draw the last frame. set() puts one pair on stage: `sites`, their two nodes, `link` from connection(),
 * `nodes`, every site by id, `captions`, what is said under each step, and `stamp`. A `quick` one starts at the line
 * between the sites, and a `still` one shows the last frame.
 */
export function askScene({ copy, pickers, motion }) {
  const drawing = shape("svg", { viewBox: `0 0 ${WIDTH} ${HEIGHT}`, "aria-hidden": "true", focusable: "false" });
  const air = shape("svg", { viewBox: `0 0 ${WIDTH} ${HEIGHT}`, class: "web-scene__air", "aria-hidden": "true", focusable: "false" });
  const labels = h("div", { class: "web-scene__labels" });
  const stamp = h("strong", { class: "decision web-stamp", "aria-hidden": "true" });
  const caption = h("div", { class: "web-caption", "aria-hidden": "true" });
  const control = button("", () => (story ? finish() : play(WHOLE)), { class: "button button--outline web-scene__control" });
  const place = (node, x, y) => {
    node.setAttribute("style", `--x: ${(x / WIDTH * 100).toFixed(2)}%; --y: ${(y / HEIGHT * 100).toFixed(2)}%`);
    return node;
  };
  const stage = h("div", { class: "web-scene__stage" },
    drawing,
    labels,
    pickers.map((picker, side) => place(h("div", { class: "web-name web-name--pick" }, picker), side ? SITE.right : SITE.left, 246)),
    place(h("span", { class: "web-name web-name--you", "aria-hidden": "true" }, copy("webYou")), YOU.x, 387),
    stamp, air);
  const element = h("div", { class: "web-scene" }, stage, h("div", { class: "web-scene__foot" }, caption, control));

  let scene = null;
  let layout = null;
  let bodies = {};
  let lines = [];
  let step = 0;
  let story = null; // WHOLE or QUICK while it plays
  let timer = 0;
  let flights = [];

  function setStory(next) {
    story = next;
    const label = copy(story ? "webSkip" : "webReplay");
    control.setAttribute("aria-label", label);
    control.setAttribute("title", label);
    const svg = shape("svg", { viewBox: "0 0 24 24", "aria-hidden": "true", focusable: "false" });
    svg.append(shape("path", { d: icon[story ? "skip" : "replay"] }));
    control.replaceChildren(svg);
  }

  function stop() {
    clearTimeout(timer);
    for (const flight of flights) flight.cancel();
    flights = [];
  }

  // Sends a token along `curves`, one after another. It is gone when it arrives; what stays is drawn on the stage.
  function fly(kind, curves, delay = 0) {
    const flyer = token(kind);
    air.append(flyer);
    const points = curves.flatMap(curve => Array.from({ length: 13 }, (_, index) => split(curve, index / 12).point));
    const frames = points.map(([x, y], index) => ({
      transform: `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`, opacity: index === 0 || index === points.length - 1 ? 0 : 1,
    }));
    const flight = flyer.animate(frames, { duration: FLIGHT_MS, delay, easing: "cubic-bezier(.4, 0, .3, 1)", fill: "both" });
    flight.finished.catch(() => {}).then(() => flyer.remove());
    flights.push(flight);
  }

  // A robot jumps a little when a token reaches it.
  function jump(body, delay) {
    const frames = [{ transform: "none" }, { transform: "translateY(-8px)" }, { transform: "none" }];
    flights.push(body.animate(frames, { duration: 340, delay, easing: "ease-out" }));
  }

  const down = [DOWN, mirror(DOWN)];
  const moves = {
    1() {
      for (const curve of down) fly("ask", [reverse(curve)]);
      for (const side of ["left", "right"]) jump(bodies[side], FLIGHT_MS - 60);
    },
    2() {
      for (const curve of down) fly("answer", [curve]);
    },
    3() {
      for (const hops of layout.routes) {
        fly("ask", hops, 250);
        fly("answer", [...hops].reverse().map(reverse), 250 + FLIGHT_MS);
      }
      const source = layout.third ? "third" : ["left", "right"].find(side => layout.roles[side] === "source");
      if (source) jump(bodies[source], FLIGHT_MS + 150);
    },
    4() {
      flights.push(stamp.animate([{ opacity: 0, scale: 1.7 }, { opacity: 1, scale: 1 }], { duration: 240, easing: "cubic-bezier(.3, .6, .4, 1)" }));
    },
  };

  // Shows the scene as it stands after `next`. styles.css draws each step from data-step; `still` skips its transitions.
  function show(next, still) {
    step = next;
    element.setAttribute("data-step", step);
    element.setAttribute("data-still", still);
    // All captions share one place, so the card keeps its height while the scene plays.
    lines.forEach((line, index) => line.setAttribute("data-on", index === Math.max(0, step - 1)));
  }

  function play(next) {
    stop();
    setStory(next);
    show(story.first - 1, true);
    const advance = to => {
      timer = setTimeout(() => {
        show(to, false);
        moves[to]();
        if (to < LAST) advance(to + 1);
        else setStory(null);
      }, story.waits[to]);
    };
    // A tab in the background draws nothing, so the story waits until someone looks.
    if (!document.hidden) advance(story.first);
  }

  function finish() {
    stop();
    setStory(null);
    show(LAST, true);
  }

  function draw() {
    const { sites, link, nodes } = scene;
    layout = sceneLayout(link, sites[0]?.id);
    const parts = [];
    bodies = {};
    labels.replaceChildren();
    // A robot for one of the two sites, or for one that comes on stage with the line, with its name.
    const add = (key, node, options) => {
      const { figure, body } = robot(node, options);
      bodies[key] = body;
      parts.push(figure);
      return figure;
    };
    const addLater = (id, options, kind, y) => {
      add(kind, nodes.get(id), options).classList.add("web-later");
      if (y) labels.append(place(h("span", { class: `web-name web-name--${kind} web-later`, "aria-hidden": "true" }, nodes.get(id).name), options.x, y));
    };
    // The lines reach the visitor's shoulders; the answers rest on them.
    down.forEach((curve, side) => parts.push(shape("path", {
      d: pathData([...curve.slice(0, 3), [YOU.x + (side ? 30 : -30), YOU.y]]), pathLength: 1, class: "web-wire",
    })));
    const both = link?.kind === "mutual";
    for (const hops of both ? layout.routes.slice(0, 1) : layout.routes) {
      for (const curve of hops) {
        parts.push(shape("path", { d: pathData(curve), pathLength: 1, class: "web-hop web-later" }), arrow(curve));
        if (both) parts.push(arrow(reverse(curve)));
      }
    }
    if (link?.kind === "none") {
      const at = `translate(${split(ACROSS, 0.5).point.join(" ")})`;
      parts.push(shape("path", { d: pathData(ACROSS), class: "web-miss web-later" }), token("none", { class: "web-token web-later", transform: at }));
    }
    if (layout.third) addLater(layout.third, { ...THIRD, role: "source" }, "third", 106);
    for (const { id, x, y, crowded } of layout.between) {
      const options = { x, y: y + 2, scale: crowded ? CROWDED : BETWEEN, role: "heard", small: true };
      // The name goes above a site on the way to a third one, whose own name fills the room below.
      addLater(id, options, layout.third ? "above" : "below", crowded ? null : layout.third ? y - 30 : y + 32);
    }
    sites.forEach((node, side) => add(side ? "right" : "left", node, {
      x: side ? SITE.right : SITE.left, y: SITE.y, role: node ? layout.roles[side ? "right" : "left"] : "unknown",
    }));
    parts.push(person(YOU.x, YOU.y));
    // The answers as they rest beside the visitor. When there is one source, the first one stops counting.
    down.forEach((curve, side) => parts.push(token("answer", {
      class: "web-token web-token--answer web-answer web-answer--" + (side ? "counts" : "repeats"), transform: `translate(${curve[3].join(" ")})`,
    })));
    drawing.replaceChildren(...parts);
    element.setAttribute("data-link", link ? link.kind === "none" ? "none" : "linked" : "unknown");
    stamp.setAttribute("class", "decision web-stamp " + (link?.kind === "none" ? "decision--go" : "decision--hold"));
    stamp.textContent = scene.stamp ?? "";
    lines = scene.captions.map(parts => h("p", {}, parts));
    caption.replaceChildren(...lines);
  }

  const onLook = () => story && play(story);
  document.addEventListener("visibilitychange", onLook);
  setStory(null);
  return {
    element,
    /** Whether the whole story has been shown for the sites on stage. */
    done: () => step === LAST,
    set(next, { quick = false, still = false } = {}) {
      scene = next;
      draw();
      control.hidden = !scene.link || !motion;
      if (scene.link && !still && motion) return play(quick ? QUICK : WHOLE);
      finish();
      // With no two sites to compare, they only stand there.
      if (!scene.link) show(0, true);
    },
    dispose() {
      document.removeEventListener("visibilitychange", onLook);
      stop();
    },
  };
}
