import { siteSize } from "../src/agent/web-map.js";

/* Where each site stands on the AI map. Linked sites pull each other close, all sites push each other away, and a
   gentle pull to the middle holds the whole together. The same map always gets the same places. */

const STEPS = 900;
// The map is this much wider than it is high.
const WIDE = 2.05;
const LINK = 16;
const FAR = 300;

/** The sites in the order they take their first seats: group by group, the largest group first, and then the unlinked. */
function byGroup(near) {
  const seen = new Set();
  const groups = [];
  for (let start = 0; start < near.length; start++) {
    if (seen.has(start)) continue;
    const group = [start];
    seen.add(start);
    for (const site of group) {
      for (const other of near[site]) {
        if (seen.has(other)) continue;
        seen.add(other);
        group.push(other);
      }
    }
    groups.push(group);
  }
  return groups.sort((a, b) => b.length - a.length).flat();
}

/**
 * Places for the sites of a map from buildWebMap(), as [id, x, y] in whole numbers around the middle. A network that no
 * site lists gets a place too when a site can ask it.
 */
export function placeSites({ sites, others, asks }) {
  const asked = new Set(asks.flat());
  const ids = [...sites, ...others.filter(other => asked.has(other.id))].map(site => site.id);
  const index = new Map(ids.map((id, at) => [id, at]));
  const links = asks.map(pair => pair.map(id => index.get(id))).filter(([a, b]) => a !== undefined && b !== undefined && a !== b);
  const near = ids.map(() => []);
  for (const [a, b] of links) {
    near[a].push(b);
    near[b].push(a);
  }
  const degree = near.map(list => list.length);
  const size = degree.map(siteSize);

  // First seats on a spiral, like the seeds of a sunflower.
  const order = byGroup(near);
  const x = new Float64Array(ids.length);
  const y = new Float64Array(ids.length);
  order.forEach((site, seat) => {
    const away = 14 * Math.sqrt(seat + .5);
    const turn = seat * Math.PI * (3 - Math.sqrt(5));
    x[site] = away * Math.cos(turn) * 1.5;
    y[site] = away * Math.sin(turn);
  });

  const dx = new Float64Array(ids.length);
  const dy = new Float64Array(ids.length);
  for (let step = 0; step < STEPS; step++) {
    const heat = (1 - step / STEPS) ** 1.4;
    for (const site of order) {
      dx[site] = dx[site] * .62 - x[site] * .0085 * heat;
      dy[site] = dy[site] * .62 - y[site] * .0085 * WIDE * WIDE * heat;
    }
    for (const [a, b] of links) {
      const [across, down] = [x[b] - x[a], y[b] - y[a]];
      const distance = Math.hypot(across, down) || .01;
      const pull = (distance - LINK - size[a] - size[b]) / distance * .5 * heat / Math.max(1, Math.min(degree[a], degree[b]) * .7);
      // The site with fewer links moves more.
      const share = degree[a] / (degree[a] + degree[b]);
      dx[a] += across * pull * (1 - share);
      dy[a] += down * pull * (1 - share);
      dx[b] -= across * pull * share;
      dy[b] -= down * pull * share;
    }
    for (let i = 0; i < order.length; i++) {
      for (let j = i + 1; j < order.length; j++) {
        const [a, b] = [order[i], order[j]];
        const [across, down] = [x[b] - x[a], y[b] - y[a]];
        const square = across * across + down * down + .01;
        if (square > FAR * FAR) continue;
        const distance = Math.sqrt(square);
        const room = size[a] + size[b] + 5;
        const push = 150 / square * heat * (degree[a] && degree[b] ? 1.5 : 1) + (distance < room ? (room - distance) / distance * .32 : 0);
        dx[a] -= across * push;
        dy[a] -= down * push;
        dx[b] += across * push;
        dy[b] += down * push;
      }
    }
    for (const site of order) {
      x[site] += dx[site];
      y[site] += dy[site];
    }
  }
  return ids.map((id, site) => [id, Math.round(x[site]), Math.round(y[site])]);
}
