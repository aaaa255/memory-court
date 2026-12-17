// The project's GitHub repository: the site's links to guides and issues open there.
// A fork can point this at its own repository, or set it to "" to link the local copies.
export const REPO_URL = "https://github.com/aaaa255/memory-court";

const repository = REPO_URL.replace(/\/$/, "");
const writeCase = repository ? repository + "/blob/HEAD/docs/write-a-case.md" : "./docs/write-a-case.md";
export const links = Object.freeze({
  contribute: repository ? repository + "/blob/HEAD/CONTRIBUTING.md" : "./CONTRIBUTING.md",
  writeCase,
  // The guide's section on replacing a report: a case that catches a stale value starts there.
  replaceEvidence: writeCase + "#4-withdraw-or-replace-evidence",
  addJudge: repository ? repository + "/blob/HEAD/docs/add-a-judge.md" : "./docs/add-a-judge.md",
  firstIssues: repository ? repository + "/issues?q=is%3Aissue+is%3Aopen+label%3A%22good+first+issue%22" : "",
  appeal: repository ? repository + "/issues/new" : "./CONTRIBUTING.md",
});

// The agent sites the clerk may ask, each only after the visitor agrees on a consent card. memory_court.hocon names
// their networks; these are their pages, which the clerk's panel links to and the clerk gives to visitors.
export const partners = Object.freeze([
  Object.freeze({ name: "Deadline Desk", page: "https://deadline-desk-agent.pages.dev/" }),
  Object.freeze({ name: "Spare Hours", page: "https://spare-hours-agent.pages.dev/" }),
]);
