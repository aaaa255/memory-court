import assert from "node:assert/strict";
import test from "node:test";
import map from "../data/agent-web.json" with { type: "json" };
import { checkSharedSource, findPair, findSites } from "../src/agent/shared-source.js";
import { webIndex } from "../src/agent/web-map.js";
import { parseRoute } from "../src/ui/router.js";

const site = (id, name, page, network) => ({ id, name, page, network });
const web = webIndex({
  read: "2026-12-21",
  sites: [
    site("deadline-desk", "Deadline Desk", "https://desk.example/", "https://old-host.example/deadline_desk"),
    site("spare-hours", "Spare Hours", "https://hours.example/", "https://hours.example/spare_hours"),
    site("spare-parts", "Spare Parts", "https://user.example/", "https://user.example/parts"),
    site("cafe", "The Harbor Café", "https://user.example/cafe/", "https://user.example/cafe/menu"),
    site("dotted", "Lex.NY", "https://lex.example/", null),
    site("twin", "Twin", "https://one.example/", null),
    site("twin-2", "TWIN", "https://two.example/", null),
    site("closed", "Closed", "https://closed.example/", "https://closed.example/net"),
  ],
  others: [{ id: "x-feed", network: "https://feed.example/net" }],
  asks: [["spare-hours", "deadline-desk"], ["spare-parts", "deadline-desk"], ["cafe", "spare-parts"], ["spare-parts", "cafe"], ["dotted", "x-feed"]],
  unread: ["closed"],
});
const ask = (first, second) => checkSharedSource({ site: first, other: second }, async () => web);
const found = text => findSites(web, text).map(item => item.id);

test("an agent site is found by its name, however it is written, or by its web address", () => {
  for (const [text, id] of [
    ["deadline desk", "deadline-desk"], ["the Deadline Desk", "deadline-desk"], ["DeadlineDesk", "deadline-desk"],
    ["Harbor Cafe", "cafe"], ["the harbor café", "cafe"], ["lex.ny", "dotted"], ["parts", "spare-parts"],
    // Its page, a page below it, its network, or its network's file; the nearest site wins on a shared host.
    ["https://hours.example", "spare-hours"], ["hours.example/about", "spare-hours"], ["HTTP://hours.example/#top", "spare-hours"],
    ["https://old-host.example/deadline_desk", "deadline-desk"], ["old-host.example/deadline_desk.network.json", "deadline-desk"],
    ["https://user.example/cafe/menu", "cafe"], ["user.example/cafe", "cafe"], ["user.example", "spare-parts"],
  ]) assert.deepEqual(found(text), [id], text);
  // Part of a word is no match, and neither is a network the directory does not list.
  for (const text of ["spa", "???", " ", "feed.example/net", "nowhere.example"]) assert.deepEqual(found(text), [], text);
});

test("a request that names no listed site, several, or one site twice is refused with what to give instead", async () => {
  for (const [args, field, reason] of [
    [{ site: "Spare Hours" }, "other", /both agent sites/],
    [{ other: "Spare Hours" }, "site", /both agent sites/],
    [{ site: "Nobody", other: "Spare Hours" }, "site", /read 2026-12-21, lists no agent site called "Nobody"/],
    [{ site: "Deadline Desk", other: "spare" }, "other", /several listed sites: Spare Hours, Spare Parts\./],
    [{ site: "twin", other: "Closed" }, "site", /Twin \(one\.example\), TWIN \(two\.example\)/],
    [{ site: "Spare Hours", other: "hours.example" }, "other", /Both are Spare Hours/],
  ]) {
    const result = findPair(web, args);
    assert.deepEqual([result.ok, result.field], [false, field], JSON.stringify(args));
    assert.match(result.reason, reason);
  }
  const unread = await checkSharedSource({ site: "Spare Hours", other: "Deadline Desk" }, async () => { throw new Error("offline"); });
  assert.equal(unread.ok, false);
  assert.match(unread.reason, /could not be read/);
});

test("the answer says how one site's answer can reach the other, when that was read, and what it cannot show", async () => {
  const asks = await ask("Deadline Desk", "Spare Hours");
  assert.equal(asks.linked, true);
  assert.equal(asks.finding, "Spare Hours can ask Deadline Desk.");
  assert.deepEqual(asks.routes, [["Spare Hours", "Deadline Desk"]], "the site that can ask comes first");
  assert.deepEqual([asks.site, asks.other.name], [{ name: "Deadline Desk", link: "https://desk.example/" }, "Spare Hours"]);
  assert.equal(asks.readOn, "2026-12-21");
  assert.match(asks.limits, /not whom it asked/);
  assert.deepEqual(parseRoute(new URL(asks.drawnAt).hash), { page: "web", a: "deadline-desk", b: "spare-hours" });

  const shared = await ask("Spare Hours", "Spare Parts");
  assert.equal(shared.finding, "Both can ask Deadline Desk.");
  assert.deepEqual(shared.routes, [["Spare Hours", "Deadline Desk"], ["Spare Parts", "Deadline Desk"]]);
  const mutual = await ask("Harbor Cafe", "Spare Parts");
  assert.deepEqual(mutual.routes, [["The Harbor Café", "Spare Parts"], ["Spare Parts", "The Harbor Café"]]);
});

test("no link found never reads as proof of two sources, and names the files nobody could read", async () => {
  const none = await ask("https://one.example/", "Spare Hours");
  assert.deepEqual([none.linked, none.routes, none.notRead], [false, [], undefined]);
  assert.match(none.limits, /sites with no link may be too/);
  // Closed is a site whose own file failed, and Lex.NY asks a network the directory does not list.
  const unread = await ask("Closed", "Lex.NY");
  assert.equal(unread.linked, false);
  assert.deepEqual(unread.notRead, ["Closed", "feed.example/net"]);
  assert.match(unread.limits, /notRead would not show/);
});

test("the shipped map answers for the clerk's partners by name and by network address", async () => {
  const shipped = webIndex(map);
  for (const args of [
    { site: "Spare Hours", other: "Deadline Desk" },
    { site: "https://spare-hours-agent.pages.dev/spare_hours", other: "https://deadline-desk-agent.pages.dev/deadline_desk" },
  ]) {
    const result = await checkSharedSource(args, async () => shipped);
    assert.deepEqual([result.linked, result.finding], [true, "Spare Hours can ask Deadline Desk."]);
  }
  // Every listed site can be named: by its label when no other shares it, and always by its page's address.
  for (const node of shipped.nodes.values()) {
    if (node.listed) assert.deepEqual(findSites(shipped, node.page).map(item => item.id), [node.id], node.page);
  }
});
