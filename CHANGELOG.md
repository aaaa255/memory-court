# Changelog

## Unreleased

- The court clerk, an optional AI assistant in a side panel. It runs in the visitor's browser with their own AI provider key. It explains cases and judges, opens a replay at any exhibit, compares two judges, tries what-ifs, and counts the independent sources behind reports a visitor describes.
- The `memory_court` agent network, so other agent sites can read a case record, count sources and check whether two agent sites can share one.
- The network has two agents: the clerk hands the reports a visitor describes to `source_counter`, the only agent that weighs them.
- The page's security policy allows the AI providers the clerk's settings list, eight more that accept calls from a browser, a model on the visitor's own computer, and inline styles for the assistant runtime.
- The Clerk button is named for what it does, for screen readers and agent checkers: "Ask the clerk" while the panel is closed, and "Close the clerk" while it is open. It still shows "Clerk". An agent checker no longer presses it again, closing the panel, while the clerk loads slowly.
- `scripts/serve.mjs` lets other sites read the JSON files, as GitHub Pages does, so the open agentic web conformance check runs on a local copy.
- The Pages workflow uploads the site and deploys it in separate jobs. A deploy no longer fails when GitHub has not yet listed the upload, and a failed deploy can be re-run alone.
- The bench always shows each judge's whole name. A long verdict, such as "Submit Friday", and any verdict in a narrow column goes down beside the dots.
- When the court is narrower than 45rem, as beside the clerk's panel or on a tablet, each row label goes above its row. A long word such as "Documentation" no longer breaks in two.
- On phones and tablets, the floating play controls no longer cover the footer's links.
- When the header is narrower than 56rem, as beside the clerk's panel or on a tablet, its links go to a second row, so the site's name and the language switch each stay on one line.
- The clerk's panel says less: one line on whose key it uses and where messages go, a short greeting and status, and none of the runtime's repeated how-to text.
- The assistant runtime is the toolkit's current copy. **Connect with Otari** works again after Otari moved its sign-in page, with a button each for US and EU accounts.
- The clerk can ask two other agentic websites, Deadline Desk and Spare Hours, when a contest closes, each only after the visitor agrees on a consent card, and then count the independent sources behind their answers. Spare Hours gets its dates from Deadline Desk, so two agreeing sites count as one source. The panel's note links to both sites, and the page's security policy allows only them besides the AI providers.
- The clerk's first sentence, which is about all another agent site learns when it calls this network, now leads with what Memory Court does for other agents: count the independent sources behind reports.
- A fourth case, "Three agents, one source", plays without a key. Three agent websites pass along one deadline, then the organizer moves it. Provenance counts one source behind five reports and follows the move. Headcount is outvoted by the relays, and Gullible and Latest repeat a stale reminder. In its other timeline, one agent reads the co-host's page, and the move leaves two records in conflict.
- The Agent web page shows why two AI sites that agree may be one source. A short scene plays it out with any two sites in the challenge's directory of agentic websites: you ask both, both give the same answer, and a red line shows whether one can ask the other, each can ask the other, or both can ask a third, from the network files the sites publish. Then the court counts one source, or finds no link. Three examples show each outcome, and a crowd of small robots shows how many of the sites can ask another. `node scripts/map-agent-web.mjs` reads the directory and every listed network file into `data/agent-web.json`; the map from December 22, 2026, covers 260 sites and 238 links. When most files cannot be read, it keeps the old map.
- The clerk and other agent sites can ask the same question with `check_shared_source`, naming each site or giving its web address. The clerk checks it before it calls two agreeing agent sites independent, and can open the pair on the Agent web page.
- The Withdrawn and Unknown stamps are darker, so they are easier to read.
- A judge that leaves out an empty `valueId` or `decision` no longer shows a split that is not there.
- On phones, the clerk's panel covers the page, so the page behind it takes no keyboard focus and screen readers skip it.
- The Pages workflow runs the tests and the case validator before it uploads the site.
- Links to the site show a preview picture.

## 0.1.0

First public release.

- Three bilingual fictional cases with one alternate timeline apiece.
- Four deterministic memory policies with evidence, dissent, verdicts, and release decisions.
- Case replay as an evidence graph with two judges side by side, a drawing for each kind of error, and author checkpoints.
- What-if editing for retractions, removals, and changes of evidence basis.
- A browser leaderboard, local validator, terminal ranking, and static preview. Each command explains its options with `--help`.
- A check on every answer a judge gives, naming the judge, exhibit, and claim when a field is wrong.
- Interface languages listed in one registry: a new language is one file and one line.
- Contributor guides, a reusable case template, and zero-dependency checks. The checks also run the guides' examples and follow their replay and section links.
