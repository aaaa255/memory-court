export function parseRoute(hash) {
  const [path, query] = hash.replace(/^#/, "").split("?", 2);
  if (!path || path === "/") return { page: "home" };
  if (path === "/count") return { page: "count" };
  if (path === "/docket") return { page: "docket" };
  if (path === "/judges") return { page: "judges" };
  if (path === "/agents") return { page: "agents" };
  if (path === "/web") {
    const params = new URLSearchParams(query);
    return { page: "web", a: params.get("a"), b: params.get("b") };
  }

  const match = /^\/case\/([^/]+)$/.exec(path);
  if (match) {
    try {
      const params = new URLSearchParams(query);
      return {
        page: "case",
        id: decodeURIComponent(match[1]),
        step: params.get("step"),
        variant: params.get("variant"),
        left: params.get("left"),
        right: params.get("right"),
      };
    } catch (error) {
      if (!(error instanceof URIError)) throw error;
    }
  }
  return { page: "not-found" };
}

/** The agent web page with sites `a` and `b` picked. */
export function webHref(a, b) {
  return "#/web?" + new URLSearchParams({ a, b });
}

export function caseHref(id, options = {}) {
  const query = new URLSearchParams();
  for (const key of ["step", "variant", "left", "right"]) {
    if (options[key]) query.set(key, options[key]);
  }
  const suffix = query.toString();
  return "#/case/" + encodeURIComponent(id) + (suffix ? "?" + suffix : "");
}
