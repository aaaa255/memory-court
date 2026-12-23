# Changelog

## Unreleased

### For visitors

- The home page starts with a box for what the visitor heard. Paste one line or a whole chat, and whoever speaks in it sits down behind the box, with a line to whom they heard it from, while a stamp counts the sources. It reads English and Chinese by rules, without an AI or a key, and uploads nothing. Until the visitor clicks it, the box plays an example by itself. It only counts, so a question typed there goes to the clerk. Below the box, six tiles lead to everything the site does, and the header has the same entries.
- The Count page counts the sources behind something the visitor heard. List who said it, people and AIs, and how each one knows, and lines lead every voice back to its source. Someone who hasn't said how they know is marked as the one to ask, and the count then says "at most". A different answer gets its own voices and its own count. The home page's box opens it with what it has read, and the visitor can correct that. What they list stays while they look at other pages or switch languages, and is not uploaded. Four examples show it at work.
- When the clerk counts sources on the home or Count page, it draws them in the counter, and the visitor can correct them or undo it. The clerk can also read what the counter holds, and its help says that this goes to the visitor's AI provider.
- The For agents page plays the three questions another site's agent can ask here, with the answers it gets, and gives the address to add to that agent.
- The AI map shows why two AI sites that agree may be one source. It draws every site in the challenge's directory of agentic websites, with a line between two sites when one can ask the other. Pick two, and the map moves in on them: can one ask the other, can each ask the other, or can both ask a third? The links come from the network files the sites publish. The map from December 22, 2026, has 260 sites, of which 123 can ask another, and 238 links.
- The court clerk is an optional AI assistant in a side panel. It runs in the visitor's browser with their own AI provider key, or with a model on their own computer. It counts the independent sources behind reports a visitor describes, explains cases and judges, opens a replay at any exhibit, compares two judges, and tries what-ifs.
- The clerk can ask two other agentic websites, Deadline Desk and Spare Hours, when a contest closes, each only after the visitor agrees on a consent card, and then count the independent sources behind their answers. Spare Hours gets its dates from Deadline Desk, so two agreeing sites count as one source. A picture on top of the panel shows this as it happens: who is asked, who answered, and who asked whom.
- A new look with fewer words. People, AIs, records and judges are drawn as figures, and red always marks a source. In a replay, the reports stand in a row with lines to what they rely on, what someone says is in a speech bubble, and the faces beside a verdict are the reports it rests on.
- The first visit is faster: the browser asks for all the page's modules at once. While they load, the page shows three dots instead of a note for people who run it on their own computer.
- The site opens in English. A visitor who switches to 中文 keeps it until they close the tab.
- A fourth case, "Three agents, one source", plays without a key. Three agent websites pass along one deadline, then the organizer moves it. Provenance counts one source behind five reports and follows the move. Headcount is outvoted by the relays, and Gullible and Latest repeat a stale reminder. In its other timeline, one agent reads the co-host's page, and the move leaves two records in conflict.
- Every page fits a phone, a tablet and the space beside the clerk's panel, works with the keyboard alone, and stays still for visitors who ask for less motion. On phones, the panel covers the page, so the page behind it takes no keyboard focus and screen readers skip it.
- Links to the site show a preview picture.

### For other agent sites

- The `memory_court` agent network lets other agent sites read a case record, count sources and check whether two agent sites can share one. The clerk's first sentence, which is about all another site learns when it calls this network, says so.
- The network has two agents: the clerk hands the reports a visitor describes to `source_counter`, the only agent that weighs them.
- `check_shared_source` answers from the data behind the AI map. It takes each site's name or web address. The clerk checks it before it calls two agreeing agent sites independent, and can open the pair on the map.
- `weigh_evidence` takes `ai` for a report that comes from an AI, so the page draws it as one.
- The page's security policy allows the AI providers the clerk's settings list, eight more that accept calls from a browser, a model on the visitor's own computer, the two partner sites, and inline styles for the assistant runtime.
- The button that opens the clerk is named "Ask the clerk", so agent checkers find it.

### For contributors

- `test/fixtures/talk.json` collects everyday chats in English and Chinese, with what the home page should read in each. A chat it misreads can be added there.
- `node scripts/map-agent-web.mjs` reads the directory and every listed network file into `data/agent-web.json`. When most files cannot be read, it keeps the old map. `--places` only moves the sites on the picture.
- `node scripts/draw-pictograms.mjs` draws the docs' pictures and the browser tab's icon from the page's own figures.
- A judge that leaves out an empty `valueId` or `decision` no longer shows a split that is not there.
- `scripts/serve.mjs` lets other sites read the JSON files, as GitHub Pages does, so the open agentic web conformance check runs on a local copy.
- The Pages workflow runs the tests and the case validator, uploads the site, and deploys it in a separate job. A deploy no longer fails when GitHub has not yet listed the upload, and a failed deploy can be re-run alone.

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
