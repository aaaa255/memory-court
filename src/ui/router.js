export function parseRoute(hash) {
  const [path, query] = hash.replace(/^#/, "").split("?", 2);
  if (!path || path === "/") return { page: "home" };
  if (path === "/docket") return { page: "docket" };
  if (path === "/judges") return { page: "judges" };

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

export function caseHref(id, options = {}) {
  const query = new URLSearchParams();
  for (const key of ["step", "variant", "left", "right"]) {
    if (options[key]) query.set(key, options[key]);
  }
  const suffix = query.toString();
  return "#/case/" + encodeURIComponent(id) + (suffix ? "?" + suffix : "");
}
