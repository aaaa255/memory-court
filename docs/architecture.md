# Architecture

## Project map

| Location | Role |
| --- | --- |
| [index.html](../index.html) | Static site entry, CSP, and local-server help. |
| [Case index](../cases/index.json) | Lists the library's cases and identifies the built-in ones. |
| [Engine entry point](../src/engine/index.js) | The public case, replay, scoring, and what-if APIs. |
| [Judge registry](../src/engine/judges/index.js) | Connects each judge module to its localized metadata. |
| [UI entry point](../src/ui/main.js) | Loads cases and renders the selected view and language. |
| [Case validator](../scripts/validate.mjs) | Checks case files, published variants, and the index. |
| [Terminal ranking](../scripts/rank.mjs) | Runs the same scoring engine as the browser. |
| [Command options](../scripts/options.mjs) | Reads each script's options and prints its `--help`. |
| [Evidence model](evidence-model.md) | Detailed format and adjudication rules. |
| [Clerk network](../memory_court.hocon) | The court clerk's instructions and tools. Builds `memory_court.network.json`. |
| [Page actions](../site-actions.js) | Registers the clerk's tools as calls to the page's `App.page` methods. |
| [Clerk reads and checks](../src/agent/court.js) | What each clerk tool reads, and the checks a change passes before the page moves. |
| [Source weighing](../src/agent/weigh.js) | Turns reports a visitor describes into a one-question case for the judges. |
| [Chat reader](../src/agent/talk.js) | Reads who says what, and who told them, out of a line or a pasted chat. It goes by rules, without an AI. |
| [Turns of phrase](../src/agent/phrases.js) | Those rules, in English and Chinese: what says nothing, what asks, how somebody says they know, and when two people say different things. |
| [Claims and voices](../src/agent/counter.js) | What the counter holds: counts its voices with the source weighing, and turns weighed reports into voices. |
| [Home page's box](../src/ui/components/hear-box.js) | Shows an example, takes what the visitor heard, seats whoever speaks in it behind the box, and counts as they type. |
| [Counter](../src/ui/components/source-counter.js) | Draws the Count page's counter and takes the visitor's changes. |
| [For agents](../src/ui/views/agents.js) | Plays what another site's agent can ask here, with the answers it gets. |
| [Figures](../src/ui/components/figures.js) | The people, robots, records and judges every page is drawn with. A red one is a source. |
| [Evidence graph](../src/ui/components/evidence-graph.js) | Draws a replay's reports as figures in a row, and who relies on whom as lines under them. |
| [Shared-source check](../src/agent/shared-source.js) | Finds two agent sites by name or web address, and says whether they can share a source. |
| [Bridge actions](../bridge/bridge-actions.js) | The three reads other agent sites may call. |
| [AI map](../src/agent/web-map.js) | Turns the challenge directory's network files into who can ask whom, and finds the link between two sites. |
| [Map picture](../src/ui/components/site-map.js) | Draws every listed site on the AI map, and moves in on the two sites the visitor compares. |
| [Map refresh](../scripts/map-agent-web.mjs) | Fetches each listed network file and writes `data/agent-web.json`, which the AI map reads. |
| [Map places](../scripts/place-sites.mjs) | Gives each site its place on the map, so that sites which can ask each other stand together. |
| [Docs drawings](../scripts/draw-pictograms.mjs) | Draws the docs' pictures and the browser tab's icon from the page's own figures. |
| [Assistant runtime](../runtime/README.md) | The agentify-website browser runtime, copied unchanged. Apache-2.0. |

## Data flow

```mermaid
flowchart TD
    json["case JSON"] -->|"load()"| valid["validated case"]
    edits["what-if edits"] -->|"fork()"| valid
    valid -->|"publicView()"| prefix["public evidence prefixes"]
    prefix -->|"run(judge)"| verdicts["step-by-step verdicts"]
    valid -->|checkpoints| score["score()"]
    verdicts --> score
    score --> appeals["appeals and scores"]
    verdicts --> model["browser view model"]
    model --> page["evidence graph, bench, stamps, and appeals"]
```

A what-if edit uses `fork()` to create a new case and sends it through the
same replay pipeline. An authored variant has its own checkable answers.

## From a chat to a count

`claimsFromTalk()` reads what a visitor puts in the home page's box: who speaks,
how each of them knows, and who says something else, such as another day. It goes
by rules, so it is instant and needs no key, and it leaves open what it cannot
tell. `test/fixtures/talk.json` holds everyday chats with what the rules should
read in each. Rules still misread some chats, and any of those can be added there.

**Look closer** hands the voices to the counter on the Count page, where the
visitor fills in what is open, corrects the rest, or lists everybody by hand. Both
hand the voices to `weighEvidence()`, the function behind the clerk's and other
agent sites' `weigh_evidence`, so a count is the same wherever it is asked for. A
voice that has not said how it knows may only repeat another, so the count is then
an upper limit. Everything stays in the page's memory until the tab is closed or
reloaded.

Until the visitor turns to the box, it shows an example, one message at a time. The
example is only the field's placeholder, so it never counts as the visitor's text.

The box is not the clerk's chat. When `asksPage()` finds that the visitor asks
something, the clerk takes the seat behind the box, and the button opens its panel
with the question in the field, for the visitor to send. The box's field is named
`search`, so that software which looks for a page's chat, such as the challenge's
conformance check, passes it by.

## The court clerk

```mermaid
flowchart LR
    visitor["visitor's message"] --> clerk
    subgraph runtime["assistant runtime"]
        clerk["court_clerk"] -->|"reports, in the visitor's words"| counter["source_counter"]
    end
    runtime <-->|"visitor's own key"| provider["AI provider"]
    clerk -->|"reads and page changes"| actions["site-actions.js"]
    counter -->|"weigh_evidence"| actions
    actions --> page["App.page in main.js"]
    page --> agent["src/agent"]
    agent --> engine["engine"]
    partner["another agent site"] -->|"bridge: three reads"| agent
    clerk -->|"after a consent card"| partners["Deadline Desk, Spare Hours"]
```

The clerk is an optional assistant in a side panel. `main.js` loads
[site.js](../site.js) the first time a visitor opens the panel, so the runtime
costs nothing until then. The runtime fills the panel's parts, and
[clerk-panel.js](../src/ui/components/clerk-panel.js) puts them in order: the key
first while there is none, the chat after that.

The picture on top of the panel shows who may talk to whom: the visitor, the
clerk, and the two sites it can ask. [clerk-scene.js](../src/ui/components/clerk-scene.js)
reads the runtime's trace, so a line moves while a call runs. When one site
answers from the other, the picture draws that too, and counts one source.

The network has two agents. `court_clerk` talks to the visitor, reads the court
and changes the page. It hands any reports a visitor describes to
`source_counter`, the only agent with `weigh_evidence`. The counter cannot see
the chat: it gets only the clerk's request, and its answer goes back to the
clerk. It has two tools. One reads the page, and the other weighs reports. On the
home and Count pages the weighing also draws the reports in the counter, which the
visitor can undo. The counter agent can change nothing else.

The agents' tools are page actions that call `App.page`, the same functions
behind the page's own controls:

- The reads return what the page shows: the open case, both judges' verdicts,
  where they split, and the answer key at the current exhibit.
- Each change passes the same checks as the page's controls before anything
  moves. The what-if menu and the clerk share `whatIfChoices()`, so the clerk
  offers only the edits the menu offers.
- Changes keep keyboard focus where it is, because the visitor may be typing in
  the chat. Every change can be undone.
- `weigh_evidence` turns the reports a visitor describes into a one-question
  case and runs the four judges on it, so its answer comes from the same engine
  as every replay.
- `check_shared_source` answers from the data behind the AI map, so the clerk,
  another site's agent and a visitor all get the same link. When the map
  shows no link, it also names the nearby network files nobody could read.

The clerk can also ask two other agent sites, Deadline Desk and Spare Hours,
each only after the visitor agrees on the runtime's consent card. Their networks
run in the visitor's browser on the visitor's key, and their answers come back
as tool results that the clerk can hand to `source_counter`, like any other
reports. The page's security policy lets the page reach only those two sites
besides the AI providers. See [Linked sites](../README.md#linked-sites).

There is no action that cannot be undone, so the clerk never asks for
confirmation. The network file is public, and the instructions in it say what
the clerk declines.

## Design rules

- Zero dependencies and no build step. Browser and Node.js import the same
  engine modules. The assistant runtime is a copied folder, and only a change
  to the clerk's network needs its build script.
- With no build step, the page is about 60 small modules. `index.html` preloads
  them, so that a browser asks for all of them at once instead of finding them
  one import after another. A test names any line that is missing.
- Engine functions are pure. Local file access stays in `scripts/`.
- Judges receive public data only. Their input for each step contains no
  later exhibits, checkpoint answers, variants, or hidden truth.
- `run()` checks every answer a judge gives. A missing or wrong field stops the
  run with the judge, the exhibit, and the claim in the message.
- Case-controlled text is rendered with `textContent` or explicit text
  nodes. Use local, relative URLs for site resources.
- The [case-writing guide](write-a-case.md) and [judge guide](add-a-judge.md)
  describe the two main places to contribute.

## Publishing

The [CI workflow](../.github/workflows/ci.yml) runs the tests, validator, and
leaderboard on Node.js 22 and 24. For a hosted copy, select GitHub Actions
under the repository's Pages source setting. The
[Pages workflow](../.github/workflows/pages.yml) publishes the repository root
on a push to main or a manual run. It uploads the site in one job and deploys it
in another, so when a deploy fails, re-run the failed job: it reuses the upload.
