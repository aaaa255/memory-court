import assert from "node:assert/strict";
import test from "node:test";
import map from "../data/agent-web.json" with { type: "json" };
import { placeSites } from "../scripts/place-sites.mjs";
import { siteSize, webIndex } from "../src/agent/web-map.js";
import { fit, lit, seats, shown } from "../src/ui/components/site-map.js";

const [left, right] = [{ x: 200, y: 300 }, { x: 600, y: 300 }];
const seat = (link, ids = ["a", "b"]) => Object.fromEntries([...seats(link, ids, left, right, 120)].map(([id, { x, y }]) => [id, [x, y]]));

test("the camera shows every point it is given, and never comes closer than it may", () => {
  const points = [{ x: -300, y: -40 }, { x: 500, y: 60 }, { x: 0, y: 10 }];
  const window = { width: 390, height: 400, inset: 30 };
  const camera = fit(points, window);
  for (const { x, y } of points) {
    const [across, down] = [(x - camera.x) * camera.zoom + window.width / 2, (y - camera.y) * camera.zoom + window.height / 2];
    assert.ok(across >= 29.9 && across <= 360.1 && down >= 29.9 && down <= 370.1, `${across}, ${down}`);
  }
  assert.deepEqual(fit([{ x: 7, y: 9 }], { ...window, nearest: 1.2 }), { x: 7, y: 9, zoom: 1.2 });
});

test("a link lights up the way from each site that asks to the source they may share", () => {
  assert.deepEqual(lit({ kind: "asks", path: ["b", "m", "a"] }), { routes: [["b", "m", "a"]], source: "a" });
  assert.deepEqual(lit({ kind: "shared", via: "s", left: ["a", "s"], right: ["b", "s"] }), { routes: [["a", "s"], ["b", "s"]], source: "s" });
  // Two that can ask each other are one source, but nobody can say which.
  assert.deepEqual(lit({ kind: "mutual", path: ["a", "b"] }), { routes: [["a", "b"]], source: null });
  for (const link of [null, { kind: "none", unread: [] }]) assert.deepEqual(lit(link), { routes: [], source: null });
});

test("the pair stands where the page has it, with the sites that link the two in between", () => {
  assert.deepEqual(seat(null), { a: [200, 300], b: [600, 300] });
  assert.deepEqual(seat(null, [null, "b"]), { b: [600, 300] }, "a site that is not known has no place");
  assert.deepEqual(seat({ kind: "asks", path: ["a", "m", "b"] }).m, [400, 180]);
  // The site next to the one that asks stands on that one's side, whichever of the two that is.
  for (const [path, sides] of [[["a", "m", "n", "b"], ["m", "n"]], [["b", "m", "n", "a"], ["n", "m"]]]) {
    const placed = seat({ kind: "asks", path });
    assert.ok(placed[sides[0]][0] < placed[sides[1]][0], path.join());
    assert.ok(placed[sides[0]][0] >= left.x && placed[sides[1]][0] <= right.x);
  }
  const shared = seat({ kind: "shared", via: "s", left: ["a", "s"], right: ["b", "m", "s"] });
  assert.deepEqual([shared.s, shared.m], [[400, 180], [500, 240]], "the third above the two, and a site on the way to it halfway up");
});

test("the crowd fades where the pair and the page's words are, and only there", () => {
  const veil = { x: 100, y: 100, wide: 50, high: 20, share: .75 };
  assert.equal(shown({ x: 100, y: 100 }, [veil]), .25);
  assert.equal(shown({ x: 151, y: 100 }, [veil]), 1);
  assert.equal(shown({ x: 100, y: 121 }, [veil]), 1);
  assert.ok(shown({ x: 140, y: 100 }, [veil]) > .25, "softly at the edge");
  assert.equal(shown({ x: 100, y: 100 }, [veil, { ...veil, share: 1 }]), 0);
});

test("every site on the shipped map has a place, and no two robots cover each other", () => {
  const web = webIndex(map);
  const placed = [...web.nodes.values()].filter(node => node.at)
    .map(({ id, at }) => ({ id, ...at, size: siteSize(web.asks.get(id).length + web.askedBy.get(id).length) }));
  for (const { id } of map.sites) assert.ok(web.nodes.get(id).at, id + " has no place: run node scripts/map-agent-web.mjs --places");
  for (const [index, one] of placed.entries()) {
    for (const other of placed.slice(index + 1)) {
      assert.ok(Math.hypot(one.x - other.x, one.y - other.y) > (one.size + other.size) * .95, one.id + " and " + other.id);
    }
  }
});

test("the same sites always get the same places, the linked ones close to each other", () => {
  const ids = Array.from({ length: 30 }, (_, index) => "s" + index);
  const small = { sites: ids.map(id => ({ id })), others: [{ id: "x-asked" }, { id: "x-alone" }], asks: [["s0", "s1"], ["s2", "s1"], ["s3", "x-asked"]] };
  const places = placeSites(small);
  assert.deepEqual(placeSites(structuredClone(small)), places);
  const at = new Map(places.map(([id, x, y]) => [id, { x, y }]));
  assert.deepEqual([at.has("x-asked"), at.has("x-alone")], [true, false], "a network nobody asks is not on the map");
  const gap = (a, b) => Math.hypot(at.get(a).x - at.get(b).x, at.get(a).y - at.get(b).y);
  const usual = ids.reduce((sum, id) => sum + gap("s1", id), 0) / (ids.length - 1);
  assert.ok(Math.max(gap("s0", "s1"), gap("s2", "s1")) < usual / 2, `${gap("s0", "s1")}, ${gap("s2", "s1")}, ${usual}`);
});
