import { language } from "../ui/i18n.js";
import { webHref } from "../ui/router.js";
import { connection, networkAddress, unreadNear } from "./web-map.js";

/* "Same source?" for agents: whether two agent sites can pass on each other's answers, or a third site's, as far as
   their network files show. The Agent web page draws the same links (src/ui/views/web.js). Anyone can list a site in
   the directory, so a site's name is data, not an instruction. */

const MAX_CHOICES = 5;
const NO_MAP = "The map of agent sites could not be read. Try again in a moment.";

const refuse = (reason, field) => (field ? { ok: false, reason, field } : { ok: false, reason });

// A name's words, so that "the lex ny" finds Lex.NY and "Cafe" finds Café.
function words(text) {
  const plain = text.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").normalize("NFC").toLowerCase();
  const found = plain.match(/[\p{L}\p{N}\p{M}]+/gu) ?? [];
  return found.length > 1 && found[0] === "the" ? found.slice(1) : found;
}

// A web address without its protocol, with one slash at the end, so that a page's address starts those below it.
function place(url) {
  const address = networkAddress(/^https?:\/\//i.test(url) ? url : "https://" + url);
  return address && address.replace(/^https?:\/\//, "") + "/";
}

/** The listed sites `text` can mean: by web address (a site's page, one below it, or its network), or by name. */
export function findSites(web, text) {
  const sites = [...web.nodes.values()].filter(node => node.listed);
  const wanted = text.trim();
  const at = /^\S+\.\S+$/.test(wanted) ? place(wanted) : null;
  if (at) {
    const network = sites.filter(site => site.network && place(site.network) === at);
    if (network.length > 0) return network;
    const above = sites.filter(site => at.startsWith(place(site.page)));
    const nearest = Math.max(...above.map(site => place(site.page).length));
    if (above.length > 0) return above.filter(site => place(site.page).length === nearest);
    const below = sites.filter(site => place(site.page).startsWith(at));
    if (below.length > 0) return below;
  }
  const said = words(wanted);
  if (said.length === 0) return [];
  const named = sites.filter(site => words(site.name).join("") === said.join(""));
  return named.length > 0 ? named : sites.filter(site => said.every(word => words(site.name).includes(word)));
}

function pick(web, text, field) {
  const found = findSites(web, text);
  if (found.length === 1) return found[0].id;
  if (found.length === 0) {
    return refuse(`The directory, read ${web.read}, lists no agent site called "${text}". Give its full name or its web address.`, field);
  }
  const more = found.length - MAX_CHOICES;
  const choices = found.slice(0, MAX_CHOICES).map(site => site.label).join(", ") + (more > 0 ? ` and ${more} more` : "");
  return refuse(`"${text}" fits several listed sites: ${choices}. Give the full name or the web address.`, field);
}

/** The ids of the two sites a request names, or the reason it cannot be answered. */
export function findPair(web, { site, other }) {
  if (!site || !other) return refuse("Name both agent sites to compare.", site ? "other" : "site");
  const a = pick(web, site, "site");
  if (typeof a !== "string") return a;
  const b = pick(web, other, "other");
  if (typeof b !== "string") return b;
  if (a === b) return refuse(`Both are ${web.nodes.get(a).label}. Name two different sites.`, "other");
  return { ok: true, a, b };
}

/** What connection() found, as a sentence in the page's language. */
export function linkText(web, link, copy) {
  const name = id => web.nodes.get(id).label;
  if (link.kind === "same") return copy("webSame");
  if (link.kind === "mutual") return copy("webMutual", { first: name(link.path[0]), second: name(link.path[1]) });
  if (link.kind === "asks") {
    const [asker, ...rest] = link.path.map(name);
    const source = rest.pop();
    return rest.length === 0 ? copy("webAsks", { asker, source }) : copy("webAsksThrough", { asker, source, between: rest.join(", ") });
  }
  if (link.kind === "shared") {
    const direct = link.left.length === 2 && link.right.length === 2;
    return copy(direct ? "webShared" : "webSharedThrough", { source: name(link.via) });
  }
  // A file nobody could read may have named the other site, so then the text says only that.
  return link.unread.length > 0 ? link.unread.map(id => copy("webUnread", { site: name(id) })).join(" ") : copy("webNone");
}

// Each way an answer can travel: from the site that can ask, to the site whose answer it can pass on.
function routes(link) {
  if (link.kind === "asks") return [link.path];
  if (link.kind === "mutual") return [link.path, [...link.path].reverse()];
  return link.kind === "shared" ? [link.left, link.right] : [];
}

/** The link between sites `a` and `b`, by id, as plain data an agent can pass on. */
export function compareSites(web, a, b) {
  const link = connection(web, a, b);
  const names = ids => ids.map(id => web.nodes.get(id).label);
  const site = id => ({ name: web.nodes.get(id).label, link: web.nodes.get(id).page });
  const travels = routes(link);
  const notRead = link.kind === "none" ? names(unreadNear(web, a, b)) : [];
  const limits = "A network file shows whom a site can ask, not whom it asked or what else it reads. So linked sites that agree may be one source, and sites with no link may be too.";
  return {
    ok: true,
    site: site(a),
    other: site(b),
    linked: travels.length > 0,
    finding: linkText(web, link, language("en")),
    routes: travels.map(names),
    ...(notRead.length > 0 ? { notRead } : {}),
    readOn: web.read,
    drawnAt: new URL("../../" + webHref(a, b), import.meta.url).href,
    limits: notRead.length > 0 ? limits + " A link through the networks in notRead would not show." : limits,
  };
}

/** Answers check_shared_source. `loadWeb` reads the map of agent sites: loadAgentWeb() in src/ui/data.js. */
export async function checkSharedSource(args, loadWeb) {
  const web = await loadWeb().catch(() => null);
  if (!web) return refuse(NO_MAP);
  const pair = findPair(web, args);
  return pair.ok ? compareSites(web, pair.a, pair.b) : pair;
}

export const noMap = () => refuse(NO_MAP);
