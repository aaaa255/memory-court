/* Who can ask whom on the open agentic web. The challenge's directory lists agentic websites, each with its network
   file, and a network file names the other networks its agents may call. A site that can call another can pass on
   that site's answers, so when the two agree they may be one source. A published link says what a site can ask, not
   what it asked for a given answer.

   scripts/map-agent-web.mjs reads the directory and the network files and builds data/agent-web.json with the first
   functions here; the page reads that file with webIndex() and connection(). */

export const DIRECTORY_PAGE = "https://github.com/cognizant-ai-labs/agentic-web/blob/main/docs/agentic_websites.md";

const plain = text => text.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/[*_`]/g, "").replace(/\s+/g, " ").trim();

/** The directory's rows: each site's name, its page, and the link to its network file. */
export function parseDirectory(markdown) {
  const sites = [];
  for (const line of markdown.split(/\r?\n/)) {
    const cells = line.replace(/^\s*\|/, "").replace(/\|\s*$/, "").split("|").map(cell => cell.trim());
    if (cells.length < 3 || !/^https?:\/\/\S+$/.test(cells[0])) continue;
    const name = plain(cells[1]).slice(0, 80);
    if (!name) continue;
    sites.push({ name, page: cells[0], link: cells.at(-1).match(/https?:\/\/[^\s)]+/)?.[0] ?? null });
  }
  return sites;
}

/** A network's address: its file's address without ".network.json", and with no query, fragment or final slash. */
export function networkAddress(url) {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
    parsed.search = "";
    parsed.hash = "";
    return parsed.href.replace(/(\.network)?\.json$/, "").replace(/\/+$/, "");
  } catch {
    return null;
  }
}

/** Where a directory link's network file is: the link itself when it names a .json file, else its address + ".network.json". */
export function networkFile(link) {
  return /\.json(\?[^#]*)?(#.*)?$/.test(link) ? link : link.replace(/\/+$/, "") + ".network.json";
}

/** The other networks a network file names: web addresses among its agents' tools, and the keys of its link labels. */
export function networkCalls(data) {
  const calls = new Set();
  for (const agent of Array.isArray(data?.tools) ? data.tools : []) {
    for (const tool of Array.isArray(agent?.tools) ? agent.tools : []) {
      if (typeof tool === "string" && /^https?:\/\//.test(tool)) calls.add(tool);
    }
  }
  const labels = data?.link_labels;
  if (labels && typeof labels === "object" && !Array.isArray(labels)) {
    for (const key of Object.keys(labels)) if (/^https?:\/\//.test(key)) calls.add(key);
  }
  return [...calls];
}

function slug(text) {
  return text.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+/, "").slice(0, 48).replace(/-+$/, "");
}

const byName = (a, b) => a.name.localeCompare(b.name, "en", { sensitivity: "base" }) || a.id.localeCompare(b.id);

/**
 * The map file's contents. `entries` are the directory's sites as parseDirectory() gives them, each with `addresses`,
 * the addresses its network answered at or was listed at, and either `calls` (networkCalls() of its file) or `error`
 * when the file could not be read. A call joins the listed site with that network address, or else the listed site
 * whose page the address sits under; a network no site lists becomes one of `others`. `read` is the date of reading.
 */
export function buildWebMap(entries, read) {
  const taken = new Set();
  const claim = base => {
    let id = base || "site";
    for (let number = 2; taken.has(id); number++) id = (base || "site") + "-" + number;
    taken.add(id);
    return id;
  };
  const sites = entries.map(entry => ({ ...entry, id: claim(slug(entry.name) || slug(new URL(entry.page).host)) }));
  const byAddress = new Map();
  for (const site of sites) for (const address of site.addresses ?? []) if (!byAddress.has(address)) byAddress.set(address, site);
  const pages = sites.map(site => ({ site, prefix: networkAddress(site.page) + "/" }))
    .filter(page => page.prefix !== "null/").sort((a, b) => b.prefix.length - a.prefix.length);

  const others = new Map();
  const asks = new Set();
  for (const site of sites) {
    for (const call of site.calls ?? []) {
      const address = networkAddress(call);
      if (!address) continue;
      const target = byAddress.get(address) ?? pages.find(page => (address + "/").startsWith(page.prefix))?.site;
      if (!target && !others.has(address)) {
        others.set(address, { id: claim("x-" + slug(address.replace(/^https?:\/\//, ""))), network: address });
      }
      const id = target ? target.id : others.get(address).id;
      if (id !== site.id) asks.add(site.id + "\n" + id);
    }
  }
  return {
    schemaVersion: 1,
    read,
    directory: DIRECTORY_PAGE,
    sites: sites.map(({ id, name, page, addresses }) => ({ id, name, page, network: addresses?.[0] ?? null })).sort(byName),
    others: [...others.values()].sort((a, b) => a.id.localeCompare(b.id)),
    asks: [...asks].map(pair => pair.split("\n")).sort((a, b) => a[0].localeCompare(b[0]) || a[1].localeCompare(b[1])),
    unread: sites.filter(site => site.error).map(site => site.id).sort(),
  };
}

const bare = address => address.replace(/^https?:\/\//, "").replace(/\/+$/, "");

/** How large a site is drawn on the AI map: larger the more links it has. scripts/place-sites.mjs leaves this much room. */
export const siteSize = links => 9 + Math.min(9, Math.sqrt(links) * 3);

/**
 * The map ready for questions: each site by id, whom it can ask, and who can ask it. Unlisted networks are named by
 * address. A site's `label` is its name, with its page's address when another site has the same name, and `at` is its
 * place on the drawn map, if it has one.
 */
export function webIndex(map) {
  const key = site => site.name.normalize("NFKC").toLowerCase();
  const named = new Map();
  for (const site of map.sites) named.set(key(site), (named.get(key(site)) ?? 0) + 1);
  const places = new Map((map.places ?? []).map(([id, x, y]) => [id, { x, y }]));
  const nodes = new Map();
  for (const site of map.sites) {
    const label = named.get(key(site)) > 1 ? `${site.name} (${bare(site.page)})` : site.name;
    nodes.set(site.id, { ...site, label, listed: true, at: places.get(site.id) ?? null });
  }
  for (const other of map.others ?? []) {
    nodes.set(other.id, { ...other, name: bare(other.network), label: bare(other.network), listed: false, at: places.get(other.id) ?? null });
  }
  const asks = new Map([...nodes.keys()].map(id => [id, []]));
  const askedBy = new Map([...nodes.keys()].map(id => [id, []]));
  for (const [from, to] of map.asks) {
    if (!nodes.has(from) || !nodes.has(to) || from === to) continue;
    asks.get(from).push(to);
    askedBy.get(to).push(from);
  }
  return { nodes, asks, askedBy, unread: new Set(map.unread ?? []), read: map.read, directory: map.directory };
}

// Every site `start` can reach along "can ask" links in at most `depth` steps, each with the shortest path to it.
function reach(web, start, depth) {
  const paths = new Map([[start, [start]]]);
  let frontier = [start];
  for (let step = 0; step < depth && frontier.length > 0; step++) {
    const next = [];
    for (const id of frontier) {
      for (const target of web.asks.get(id) ?? []) {
        if (paths.has(target)) continue;
        paths.set(target, [...paths.get(id), target]);
        next.push(target);
      }
    }
    frontier = next;
  }
  return paths;
}

/**
 * How the answers of sites `a` and `b` may share a source, through at most `depth` links on each side:
 * - "asks": `path` runs from the site that can ask, through any sites between, to the site whose answers it can pass on;
 * - "mutual": each can ask the other directly;
 * - "shared": both can reach `via`, `a` by `left` and `b` by `right`, each path ending at `via`;
 * - "none": no link was found; `unread` names whichever of the two had a network file that could not be read;
 * - "same": `a` and `b` are one site.
 * The shorter route wins, then the one whose site's name sorts first, so the order of `a` and `b` does not matter.
 */
export function connection(web, a, b, depth = 3) {
  if (a === b) return { kind: "same", path: [a] };
  const fromA = reach(web, a, depth);
  const fromB = reach(web, b, depth);
  const there = fromA.get(b);
  const back = fromB.get(a);
  if (there?.length === 2 && back?.length === 2) return { kind: "mutual", path: [a, b] };
  if (there || back) {
    const shorter = (there?.length ?? Infinity) - (back?.length ?? Infinity) || byName(web.nodes.get(a), web.nodes.get(b));
    return { kind: "asks", path: shorter < 0 ? there : back };
  }
  const name = id => web.nodes.get(id)?.name ?? id;
  let best = null;
  for (const [id, left] of fromA) {
    const right = fromB.get(id);
    if (!right || id === a) continue;
    const length = left.length + right.length;
    if (!best || length < best.length
      || (length === best.length && name(id).localeCompare(name(best.via), "en", { sensitivity: "base" }) < 0)) {
      best = { via: id, left, right, length };
    }
  }
  if (best) return { kind: "shared", via: best.via, left: best.left, right: best.right };
  return { kind: "none", unread: [a, b].filter(id => web.unread.has(id)) };
}

/** The networks at or near `a` and `b` whose files nobody read, so a link through them would not show. */
export function unreadNear(web, a, b, depth = 3) {
  // The last step of a route needs no file of its own.
  const near = new Set([...reach(web, a, depth - 1).keys(), ...reach(web, b, depth - 1).keys()]);
  return [...near].filter(id => web.unread.has(id) || !web.nodes.get(id).listed);
}

/** The listed sites by name. */
export function listedSites(web) {
  return [...web.nodes.values()].filter(node => node.listed).sort(byName);
}

/** The listed sites that the most other sites can ask, most first; ties by name. */
export function mostAsked(web, count = 6) {
  return listedSites(web).filter(node => web.askedBy.get(node.id).length > 0)
    .sort((a, b) => web.askedBy.get(b.id).length - web.askedBy.get(a.id).length || byName(a, b))
    .slice(0, count).map(node => ({ id: node.id, askers: web.askedBy.get(node.id).length }));
}

/**
 * A pair of sites for each answer connection() can give: `asks`, where one can ask the other, `shared`, where both can
 * ask a third, and `none`. All three start from the same site, so only the second one changes between them. That is
 * `first` with `second` while the map links them, or else the most asked site with one that can ask it. An answer the
 * map has no pair for is left out.
 */
export function examplePairs(web, first, second) {
  const direct = (a, b) => {
    const link = web.nodes.get(a)?.listed && web.nodes.get(b)?.listed ? connection(web, a, b) : null;
    return link?.kind === "asks" && link.path.length === 2 ? link.path : null;
  };
  const [hub] = mostAsked(web, 1);
  const asks = direct(first, second) ?? (hub ? web.askedBy.get(hub.id).map(id => direct(id, hub.id)).find(Boolean) : null);
  if (!asks) return {};
  const [site] = asks;
  const find = (candidates, fits) => candidates.map(({ id }) => id).find(id => id !== site && fits(connection(web, site, id)));
  const shared = find(listedSites(web), link => link.kind === "shared" && link.left.length === 2 && link.right.length === 2);
  const none = find(mostAsked(web, Infinity), link => link.kind === "none" && link.unread.length === 0);
  return { asks, ...(shared && { shared: [site, shared] }), ...(none && { none: [site, none] }) };
}
