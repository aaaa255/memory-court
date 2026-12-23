import { siteSize } from "../../agent/web-map.js";
import { h } from "../dom.js";
import { clamp, mapPen, mix } from "./map-pen.js";

/* The AI map: one small robot for every listed site, and a line from each to the sites it can ask. It is drawn on a
   canvas, since hundreds of moving parts are too many for elements. show() flies to a pair of sites, lets the two step
   out of the crowd, and leads a red arrow to the source they may share. Red dots run along the other lines, from a
   site to whoever can pass its answers on. The picture is for sighted visitors: the page says the same in words, and
   its menus pick the same sites. */

const FLIGHT_MS = 1100;
// When each part of a pair's picture starts after show(), and how long it takes.
const PARTS = { dim: [200, 600], pop: [450, 550], arrows: [1100, 650], source: [1700, 250] };
export const PICTURE_MS = 1950;
const STEP_MS = 500;
const NEAREST = 1.45;
// Half the width of a robot's head in px: the largest in the crowd, one of the pair, one that links them, and one of
// the pair seen from afar.
const HALF = { crowd: 16, pair: 38, link: 27, far: 12 };
// How far above the pair a site that links them stands.
const LIFT = 128;
const PULSES = 16;
const NAMED = 7;

const ease = t => (t < .5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
const settle = t => 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2;

/** The camera that shows all `points` in a window of `width` by `height` px, with `inset` px to spare on each side. */
export function fit(points, { width, height, inset = 26, nearest = NEAREST }) {
  const [xs, ys] = [points.map(point => point.x), points.map(point => point.y)];
  const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const zoom = Math.min(nearest, Math.max(40, width - inset * 2) / Math.max(1, right - left), Math.max(40, height - inset * 2) / Math.max(1, bottom - top));
  return { x: (left + right) / 2, y: (top + bottom) / 2, zoom };
}

/** What a link from connection() lights up: its `routes`, each from the site that asks to the source, and the `source`. */
export function lit(link) {
  if (link?.kind === "asks") return { routes: [link.path], source: link.path.at(-1) };
  if (link?.kind === "mutual") return { routes: [link.path], source: null };
  if (link?.kind === "shared") return { routes: [link.left, link.right], source: link.via };
  return { routes: [], source: null };
}

/**
 * Where a pair's picture has its sites: the first of the pair at the point `left`, the second at `right`, and the sites
 * between them, or the third one that both can ask, in a row `lift` px higher. A site that is not known (null) gets no
 * place.
 */
export function seats(link, [first, second], left, right, lift) {
  const seat = new Map([[first, { ...left, half: HALF.pair }], [second, { ...right, half: HALF.pair }]]);
  seat.delete(null);
  const top = { x: (left.x + right.x) / 2, y: left.y - lift };
  const put = (id, x, y, room) => seat.has(id) || seat.set(id, { x, y, half: Math.min(HALF.link, room * .3) });
  if (link?.path) {
    const between = link.path.slice(1, -1);
    if (link.path[0] !== first) between.reverse();
    const step = (right.x - left.x) / 2;
    between.forEach((id, index) => put(id, top.x + (index - (between.length - 1) / 2) * step, top.y, step));
  }
  if (link?.via) {
    put(link.via, top.x, top.y, Infinity);
    for (const [from, path] of [[left, link.left], [right, link.right]]) {
      const steps = path.length - 1;
      path.forEach((id, index) => put(id, mix(from.x, top.x, index / steps), mix(from.y, top.y, index / steps), Math.hypot(top.x - from.x, lift) / steps));
    }
  }
  return seat;
}

/** How much of what stands at a point is left by `veils`, soft ellipses that each hide a `share` of it: 0 to 1. */
export function shown({ x, y }, veils) {
  return veils.reduce((left, veil) => {
    const out = Math.hypot((x - veil.x) / veil.wide, (y - veil.y) / veil.high);
    return left * mix(1, clamp((out - .6) / .4, 0, 1), veil.share);
  }, 1);
}

/**
 * The map of `web`, from webIndex(). `motion` says whether it may move, and `drift` lets the camera wander over the
 * crowd, for a picture nobody steers. A pair stands where the page has its two elements `stands`: a robot's middle is
 * the middle of the element's upper edge. `covered()` lists the page's words and buttons that lie over the map, first
 * those that always do and then those of the pair, and `onPick(id)` hears which robot was pressed. show({ pair, link })
 * flies to a pair of sites, or draws it at once when `still`; step(back) steps back to see all of the map, or returns
 * to the pair.
 */
export function siteMap(web, { motion, drift = false, stands = [], covered = () => [[], []], onPick }) {
  const canvas = h("canvas", { class: "site-map", "aria-hidden": "true" });
  const context = canvas.getContext?.("2d");
  const sites = [...web.nodes.values()].filter(node => node.at).map(node => {
    const links = web.asks.get(node.id).length + web.askedBy.get(node.id).length;
    return { ...node.at, id: node.id, label: node.label, listed: node.listed, links, size: siteSize(links) };
  });
  if (!context || sites.length === 0) return { element: canvas, show() {}, step() {}, dispose() {} };

  const byId = new Map(sites.map(site => [site.id, site]));
  const links = [...web.asks].flatMap(([from, targets]) => targets.map(to => [byId.get(from), byId.get(to)])).filter(([from, to]) => from && to);
  const hubs = sites.filter(site => site.listed).sort((a, b) => b.links - a.links).slice(0, NAMED);

  let pen = null; // made when the map stands on the page, since it takes the page's colours
  let [width, height] = [0, 0];
  let camera = null;
  let flight = null;
  let focus = null; // the pair on show, what links it, and when it was put there
  let near = false; // whether the camera is at the pair or shows the whole map
  let hover = null;
  let drag = null;
  let frame = 0;
  let inView = true;
  let [left, right] = [{ x: 0, y: 0 }, { x: 0, y: 0 }];
  let hidden = [[], []];
  const pulses = [];
  const started = performance.now();

  // The map is wider than it is high. On a phone it lies on its side.
  const spot = site => (height > width ? { x: site.y, y: site.x } : site);
  const everything = () => fit(sites.map(spot), { width, height });
  const target = () => (focus && near ? fit(focus.stops.map(spot), { width, height, inset: 90 }) : everything());
  const since = (part, now) => clamp((now - focus.start - PARTS[part][0]) / PARTS[part][1], 0, 1);
  // How far the picture of the pair has made way for the whole map again.
  const away = now => (focus?.back ? clamp((now - focus.back) / STEP_MS, 0, 1) : 0);
  // Where a site is on the canvas and half the width of its head. The pair and what links it step out of the crowd.
  function place(site, now) {
    const { x, y } = spot(site);
    const crowd = { x: (x - camera.x) * camera.zoom + width / 2, y: (y - camera.y) * camera.zoom + height / 2, half: clamp(site.size * .92 * camera.zoom, 3.2, HALF.crowd) };
    const seat = focus?.seats.get(site.id);
    if (!seat) return crowd;
    const out = ease(since("pop", now)) * (1 - ease(away(now)));
    const half = mix(mix(crowd.half, seat.half, settle(since("pop", now))), HALF.far, away(now));
    return { x: mix(crowd.x, seat.x, out), y: mix(crowd.y, seat.y, out), half };
  }

  function draw(now) {
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.clearRect(0, 0, width, height);
    const at = new Map(sites.map(site => [site, place(site, now)]));
    const chosen = new Set(focus?.stops);
    // How far the crowd has stepped back for the pair.
    const dim = focus ? since("dim", now) * (1 - away(now)) : 0;

    const own = ([from, to]) => chosen.has(from) || chosen.has(to);
    const ends = list => list.map(link => link.map(site => at.get(site)));
    const weight = clamp(camera.zoom * 1.1, 1, 1.6);
    pen.lines(ends(links.filter(link => !own(link))), pen.tint(mix(.34, .2, dim)), weight);
    if (dim < 1) pen.lines(ends(links.filter(own)), pen.tint(.34 * (1 - dim)), weight);
    if (motion) {
      while (pulses.length < PULSES) pulses.push({ link: links[Math.floor(Math.random() * links.length)], start: now + Math.random() * 2400, length: 900 + Math.random() * 700 });
      context.globalAlpha = mix(1, .45, dim);
      for (let index = pulses.length - 1; index >= 0; index--) {
        const { link, start, length } = pulses[index];
        const gone = (now - start) / length;
        if (gone > 1) pulses.splice(index, 1);
        if (gone <= 0 || gone >= 1 || (dim > 0 && own(link))) continue;
        const [to, from] = link.map(site => at.get(site));
        pen.dot({ x: mix(from.x, to.x, ease(gone)), y: mix(from.y, to.y, ease(gone)) }, clamp(camera.zoom * 3.2, 2, 4), { fill: pen.red });
      }
      context.globalAlpha = 1;
    }
    // The crowd makes way for the pair and for the page's words.
    const veils = hidden[0].map(box => ({ ...box, share: 1 }));
    if (dim > 0) {
      const high = Math.max(0, ...[...focus.seats.values()].map(seat => left.y - seat.y));
      const pair = { x: (left.x + right.x) / 2, y: left.y - 6 - high / 2, wide: (right.x - left.x) / 2 + Math.min(230, width * .34), high: 165 + high / 2 };
      veils.push(...[pair, ...hidden[1]].map(box => ({ ...box, share: dim })));
    }
    for (const veil of veils) pen.clearing(veil, veil.wide, veil.high, veil.share);
    for (const site of sites) {
      const spot = at.get(site);
      if (chosen.has(site) || spot.x < -40 || spot.y < -40 || spot.x > width + 40 || spot.y > height + 40) continue;
      const strength = mix(1, .4, dim) * shown(spot, veils);
      if (strength < .03) continue;
      if (site.listed) pen.robot(spot, spot.half, { line: pen.tint(strength * (site.links ? 1 : .42)) });
      // A network that no site lists is a plain dot.
      else pen.dot(spot, clamp(camera.zoom * 3.6, 2, 6), { fill: pen.surface, stroke: pen.tint(strength * .5) });
    }
    // No name runs into another. The pair's come first, then those of the sites with the most links.
    const taken = [];
    const label = (site, size, taken) => pen.name(site.label, { x: at.get(site).x, y: at.get(site).y + at.get(site).half * .75 + size * .5 + 5 }, width, { size, widest: 260, taken });
    if (focus) drawPair(at, now, taken);
    if (!drift && dim < 1) {
      context.globalAlpha = 1 - dim;
      for (const site of hubs) if (!chosen.has(site) && site !== hover) label(site, 11.5, taken);
      context.globalAlpha = 1;
    }
    if (hover && !chosen.has(hover)) {
      const own = links.filter(link => link.includes(hover) && !link.some(site => chosen.has(site)));
      for (const link of own) pen.lines(ends([link]), link[0] === hover ? pen.red : pen.tint(1), 2);
      for (const site of new Set(own.flat())) if (site !== hover && site.listed) pen.robot(at.get(site), at.get(site).half);
      pen.robot(at.get(hover), Math.max(at.get(hover).half, 11));
      label(hover, 13.5);
    }
  }

  function drawPair(at, now, taken) {
    const { pair, stops, routes, source, both } = focus;
    const known = since("source", now) > .5;
    const popped = Math.max(0, settle(since("pop", now)));
    const stay = 1 - away(now);
    for (const route of routes) pen.arrows(route.map(site => at.get(site)), ease(since("arrows", now)), both);
    pair.forEach((site, index) => {
      if (!site) return pen.robot([left, right][index], HALF.pair * popped, { line: pen.tint(.42), dashed: true });
      const role = site === source ? "source" : routes.length > 0 && !both ? "copy" : "own";
      if (stay > 0) pen.answer(at.get(site), at.get(site).half, index === 0 ? -1 : 1, known ? role : "own", popped * stay);
    });
    for (const site of stops) pen.robot(at.get(site), at.get(site).half, site === source && known ? { fill: pen.red, eye: pen.surface } : {});
    const name = (site, side, alpha, widest, taken) => {
      const spot = at.get(site);
      context.globalAlpha = alpha;
      const done = pen.name(site.label, { x: spot.x, y: side < 0 ? spot.y - spot.half * 1.5 - 15 : spot.y + spot.half * .75 + 13 }, width, { size: 15, color: site === source && known ? pen.red : pen.tint(1), widest, taken });
      context.globalAlpha = 1;
      return done;
    };
    // The page has the names of the two under their robots. The third site they can ask is named here, and so are the
    // sites in a row between them; those on the way up to a third have no room for a name.
    const row = stops.filter(site => !pair.includes(site) && routes.length === 1);
    const others = routes.length > 1 && !pair.includes(source) ? [source] : row;
    if (popped > .5 && stay > 0) for (const site of others) name(site, -1, clamp(popped * 2 - 1, 0, 1) * stay, others.length > 1 ? (right.x - left.x) / 2 - 10 : Math.min(330, width * .62));
    // Seen from afar, the two are named on the map, below their robots or else above. The source has the first choice.
    if (stay < 1) {
      for (const site of pair.filter(Boolean).sort((x, y) => (y === source) - (x === source))) {
        if (!name(site, 1, 1 - stay, 260, taken)) name(site, -1, 1 - stay, 260, taken);
      }
    }
  }

  function tick(now) {
    frame = 0;
    if (!pen || !camera) return;
    if (flight) {
      const gone = clamp((now - flight.start) / FLIGHT_MS, 0, 1);
      const [from, to, t] = [flight.from, flight.to, ease(gone)];
      // Zoom by ratio, so that the way in looks as steady as the way out.
      const zoom = from.zoom * (to.zoom / from.zoom) ** t;
      const share = from.zoom === to.zoom ? t : (1 / from.zoom - 1 / zoom) / (1 / from.zoom - 1 / to.zoom);
      camera = { x: mix(from.x, to.x, share), y: mix(from.y, to.y, share), zoom };
      if (gone === 1) flight = null;
    } else if (drift && motion) {
      const t = (now - started) / 1000;
      const home = everything();
      camera = { x: home.x + 230 * Math.sin(t / 23), y: home.y + 90 * Math.sin(t / 17 + 1), zoom: Math.max(home.zoom * 1.5, .75) };
    }
    draw(now);
    if (motion && inView && !document.hidden) frame = requestAnimationFrame(tick);
  }
  function redraw() {
    if (!frame) frame = requestAnimationFrame(tick);
  }
  function fly(still) {
    if (!pen) return;
    if (still || !motion || !camera) [camera, flight] = [target(), null];
    else flight = { from: camera, to: target(), start: performance.now() };
    redraw();
  }

  // The page's own parts over the map: where the pair stands, and what must not have robots behind it.
  function measure() {
    const bounds = canvas.getBoundingClientRect();
    const within = element => {
      const box = element.getBoundingClientRect();
      return { x: box.left - bounds.left + box.width / 2, y: box.top - bounds.top, box };
    };
    if (stands.length === 2) [left, right] = stands.map(within);
    hidden = covered().map(list => list.map(within).map(({ x, y, box }) => ({ x, y: y + box.height / 2, wide: box.width * .7 + 55, high: box.height * .7 + 50 })));
    if (focus) focus.seats = seats(focus.link, focus.ids, left, right, Math.min(LIFT, left.y - 78));
  }

  function siteAt(event) {
    const bounds = canvas.getBoundingClientRect();
    const [x, y] = [event.clientX - bounds.left, event.clientY - bounds.top];
    const now = performance.now();
    let best = null;
    let nearest = event.pointerType === "touch" ? 24 : 12;
    for (const site of sites) {
      if (!site.listed) continue;
      const spot = place(site, now);
      const gap = Math.hypot(spot.x - x, spot.y - y) - spot.half;
      if (gap < nearest) [best, nearest] = [site, gap];
    }
    return best;
  }
  if (onPick) {
    canvas.addEventListener("pointerdown", event => {
      if (event.button === 0 && camera) drag = { x: event.clientX, y: event.clientY, camera, moved: false };
    });
    canvas.addEventListener("pointermove", event => {
      if (!camera) return;
      if (drag) {
        const [dx, dy] = [event.clientX - drag.x, event.clientY - drag.y];
        if (!drag.moved && Math.hypot(dx, dy) < 5) return;
        if (!drag.moved) canvas.setPointerCapture?.(event.pointerId);
        drag.moved = true;
        [flight, hover] = [null, null];
        camera = { ...drag.camera, x: drag.camera.x - dx / drag.camera.zoom, y: drag.camera.y - dy / drag.camera.zoom };
        canvas.setAttribute("data-grab", "true");
        return redraw();
      }
      if (event.pointerType === "touch") return;
      const found = siteAt(event);
      if (found === hover) return;
      hover = found;
      canvas.setAttribute("data-over", String(Boolean(found)));
      redraw();
    });
    canvas.addEventListener("pointerup", event => {
      const pressed = drag && !drag.moved ? siteAt(event) : null;
      drag = null;
      canvas.removeAttribute("data-grab");
      if (pressed) onPick(pressed.id);
    });
    canvas.addEventListener("pointercancel", () => { drag = null; canvas.removeAttribute("data-grab"); });
    canvas.addEventListener("pointerleave", () => { hover = null; redraw(); });
  }

  const sizes = new ResizeObserver(() => {
    const size = [canvas.clientWidth, canvas.clientHeight];
    if (!size[0] || (size[0] === width && size[1] === height)) return;
    [width, height] = size;
    if (!pen) {
      const style = getComputedStyle(canvas);
      const [ink, red, surface, font] = ["--ink-rgb", "--red-rgb", "--surface", "--display"].map(name => style.getPropertyValue(name).trim());
      pen = mapPen(context, { ink, red: `rgb(${red})`, surface, font });
    }
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    measure();
    if (flight) flight.to = target();
    else camera = target();
    // A new size empties the canvas, so draw now and not in the next frame.
    draw(performance.now());
    redraw();
  });
  sizes.observe(canvas);
  const sight = new IntersectionObserver(([entry]) => {
    inView = entry.isIntersecting;
    if (inView) redraw();
  });
  sight.observe(canvas);
  document.addEventListener("visibilitychange", redraw);

  return {
    element: canvas,
    show({ pair, link }, { still = false } = {}) {
      const { routes, source } = lit(link);
      const stops = [...new Set([...pair, ...routes.flat()])].map(id => byId.get(id)).filter(Boolean);
      near = stops.length > 0;
      focus = near ? {
        ids: pair, link, stops, pair: pair.map(id => byId.get(id)), routes: routes.map(path => path.map(id => byId.get(id))), source: byId.get(source),
        both: link?.kind === "mutual", start: performance.now() - (still || !motion ? PICTURE_MS : 0), back: 0, seats: new Map(),
      } : null;
      measure();
      fly(still);
    },
    step(back) {
      near = !back && Boolean(focus);
      if (focus) focus.back = back ? performance.now() - (motion ? 0 : STEP_MS) : 0;
      fly(false);
    },
    dispose() {
      cancelAnimationFrame(frame);
      sizes.disconnect();
      sight.disconnect();
      document.removeEventListener("visibilitychange", redraw);
    },
  };
}
