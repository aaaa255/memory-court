import assert from "node:assert/strict";
import test from "node:test";
import map from "../data/agent-web.json" with { type: "json" };
import {
  buildWebMap, connection, examplePairs, listedSites, mostAsked, networkAddress, networkCalls, networkFile, parseDirectory, webIndex,
} from "../src/agent/web-map.js";
import { parseRoute, webHref } from "../src/ui/router.js";

const directory = `# Agentic Websites

| URL | Name | Description | DevPost Team | Agent URL |
|---|---|---|---|---|
|https://desk.example/|Deadline **Desk**| Lists contests.| - | [Link](https://old-host.example/deadline_desk.network.json) |
|https://hours.example/|Spare Hours| Asks [Deadline Desk](https://desk.example/).| team | [Link](https://hours.example/spare_hours) |
| https://user.github.io/court/ |Court| Asks both.| - | [Link](https://user.github.io/court/court.network.json)
|https://user.github.io/other/|Other| Unread.| - | [Link](https://user.github.io/other/other.network.json) |
|not a site|Ignored| - | - | - |
`;

test("the directory's rows give each site's name, page and network link", () => {
  assert.deepEqual(parseDirectory(directory), [
    { name: "Deadline Desk", page: "https://desk.example/", link: "https://old-host.example/deadline_desk.network.json" },
    { name: "Spare Hours", page: "https://hours.example/", link: "https://hours.example/spare_hours" },
    { name: "Court", page: "https://user.github.io/court/", link: "https://user.github.io/court/court.network.json" },
    { name: "Other", page: "https://user.github.io/other/", link: "https://user.github.io/other/other.network.json" },
  ]);
  assert.equal(networkFile("https://hours.example/spare_hours"), "https://hours.example/spare_hours.network.json");
  assert.equal(networkFile("https://a.example/a.network.json?v=2"), "https://a.example/a.network.json?v=2");
  assert.equal(networkAddress("https://a.example/a.network.json?v=2#top"), "https://a.example/a");
  assert.equal(networkAddress("https://a.example/a/"), "https://a.example/a");
  assert.equal(networkAddress("javascript:alert(1)"), null);
});

test("a network file names the networks its agents can call and those it labels", () => {
  const calls = networkCalls({
    tools: [
      { name: "front", tools: ["site_action", "https://desk.example/deadline_desk", { url: "https://ignored.example/x" }] },
      { name: "helper", tools: "not a list" },
    ],
    link_labels: { "https://labels.example/net": "Labelled", plain: "no address" },
  });
  assert.deepEqual(calls, ["https://desk.example/deadline_desk", "https://labels.example/net"]);
  assert.deepEqual(networkCalls(null), []);
});

test("calls join listed sites by address or page, unlisted networks become their own nodes, and self-calls drop", () => {
  const [desk, hours, court, other] = parseDirectory(directory);
  const built = buildWebMap([
    { ...desk, addresses: ["https://desk.example/deadline_desk", "https://old-host.example/deadline_desk"], calls: [] },
    { ...hours, addresses: ["https://hours.example/spare_hours"], calls: ["https://old-host.example/deadline_desk"] },
    { ...court, addresses: ["https://user.github.io/court/court"], calls: [
      "https://desk.example/deadline_desk", "https://hours.example/spare_hours",
      "https://user.github.io/other/other", "https://elsewhere.example/feed", "https://user.github.io/court/court",
    ] },
    { ...other, addresses: ["https://user.github.io/other/other"], error: "HTTP 404" },
  ], "2026-12-21");
  assert.deepEqual(built.sites.map(site => site.id), ["court", "deadline-desk", "other", "spare-hours"]);
  assert.deepEqual(built.others, [{ id: "x-elsewhere-example-feed", network: "https://elsewhere.example/feed" }]);
  assert.deepEqual(built.asks, [
    ["court", "deadline-desk"], ["court", "other"], ["court", "spare-hours"], ["court", "x-elsewhere-example-feed"],
    ["spare-hours", "deadline-desk"],
  ]);
  assert.deepEqual(built.unread, ["other"]);
  assert.equal(built.read, "2026-12-21");
});

test("two sites are linked when one can ask the other or both can ask a third, and the link is spelled out", () => {
  const web = webIndex({
    read: "2026-12-21",
    sites: ["a", "b", "c", "d", "e", "f", "g"].map(id => ({ id, name: id.toUpperCase(), page: "https://" + id + ".example/" })),
    others: [{ id: "x-feed", network: "https://feed.example/net" }],
    asks: [["a", "b"], ["b", "c"], ["d", "c"], ["e", "x-feed"], ["f", "x-feed"], ["a", "zz"]],
    unread: ["g"],
  });
  assert.deepEqual(connection(web, "a", "b"), { kind: "asks", path: ["a", "b"] });
  assert.deepEqual(connection(web, "b", "a"), { kind: "asks", path: ["a", "b"] });
  assert.deepEqual(connection(web, "a", "c"), { kind: "asks", path: ["a", "b", "c"] });
  assert.deepEqual(connection(web, "a", "d"), { kind: "shared", via: "c", left: ["a", "b", "c"], right: ["d", "c"] });
  assert.deepEqual(connection(web, "e", "f"), { kind: "shared", via: "x-feed", left: ["e", "x-feed"], right: ["f", "x-feed"] });
  assert.deepEqual(connection(web, "a", "g"), { kind: "none", unread: ["g"] });
  assert.deepEqual(connection(web, "a", "c", 1), { kind: "none", unread: [] });
  assert.deepEqual(connection(web, "c", "c"), { kind: "same", path: ["c"] });
  assert.equal(web.nodes.get("x-feed").name, "feed.example/net");
  assert.deepEqual(mostAsked(web), [{ id: "c", askers: 2 }, { id: "b", askers: 1 }]);
});

test("the link between two sites is the same whichever is named first", () => {
  const web = webIndex({
    read: "2026-12-21",
    sites: ["a", "b", "c", "d", "e"].map(id => ({ id, name: id.toUpperCase(), page: "https://" + id + ".example/" })),
    // A reaches C through B, and C asks A itself. D and E ask each other.
    asks: [["a", "b"], ["b", "c"], ["c", "a"], ["d", "e"], ["e", "d"]],
  });
  for (const pair of [["a", "c"], ["c", "a"]]) assert.deepEqual(connection(web, ...pair), { kind: "asks", path: ["c", "a"] }, "the shorter way round");
  assert.deepEqual(connection(web, "d", "e"), { kind: "mutual", path: ["d", "e"] });
  assert.deepEqual(connection(web, "e", "d"), { kind: "mutual", path: ["e", "d"] });

  const shipped = webIndex(map);
  const linked = [...new Set(map.asks.flat())].filter(id => shipped.nodes.get(id).listed);
  for (const a of linked) {
    for (const b of linked) {
      const [there, back] = [connection(shipped, a, b), connection(shipped, b, a)];
      if (there.kind === "asks") assert.deepEqual(there, back, a + " and " + b);
      else assert.deepEqual([there.kind, there.via], [back.kind, back.via], a + " and " + b);
    }
  }
});

test("the examples are a pair for each answer, with the same first site, and fall back when a site leaves the map", () => {
  const sites = ["a", "b", "c", "d", "e"].map(id => ({ id, name: id.toUpperCase(), page: "https://" + id + ".example/" }));
  const web = webIndex({ read: "2026-12-21", sites, others: [], asks: [["a", "b"], ["c", "b"], ["d", "e"]], unread: [] });
  assert.deepEqual(listedSites(web).map(({ id }) => id), ["a", "b", "c", "d", "e"]);
  const examples = { asks: ["a", "b"], shared: ["a", "c"], none: ["a", "e"] };
  assert.deepEqual(examplePairs(web, "a", "b"), examples);
  assert.deepEqual(examplePairs(web, "gone", "b"), examples, "the most asked site and one that asks it");
  assert.deepEqual(examplePairs(webIndex({ read: "2026-12-21", sites, others: [], asks: [], unread: [] }), "a", "b"), {});
  const shipped = webIndex(map);
  for (const [kind, pair] of Object.entries(examplePairs(shipped, "spare-hours", "deadline-desk"))) {
    assert.equal(connection(shipped, ...pair).kind, kind);
  }
});

test("the shipped map is consistent and shows the clerk's two partners", () => {
  assert.match(map.read, /^\d{4}-\d{2}-\d{2}$/);
  const ids = [...map.sites, ...map.others].map(node => node.id);
  assert.equal(new Set(ids).size, ids.length, "ids are unique");
  for (const site of map.sites) assert.match(site.page, /^https?:\/\//, site.id);
  for (const [from, to] of map.asks) assert.ok(ids.includes(from) && ids.includes(to) && from !== to, from + " → " + to);
  for (const id of map.unread) assert.ok(map.sites.some(site => site.id === id), id);

  const web = webIndex(map);
  assert.deepEqual(connection(web, "spare-hours", "deadline-desk"), { kind: "asks", path: ["spare-hours", "deadline-desk"] });
  assert.deepEqual(connection(web, "memory-court", "deadline-desk"), { kind: "asks", path: ["memory-court", "deadline-desk"] });
  assert.ok(web.asks.get("memory-court").includes("spare-hours"));
});

test("the agent web route keeps both picked sites", () => {
  const route = parseRoute(webHref("spare-hours", "deadline-desk"));
  assert.deepEqual(route, { page: "web", a: "spare-hours", b: "deadline-desk" });
  assert.deepEqual(parseRoute("#/web"), { page: "web", a: null, b: null });
});
