English | [简体中文](README.zh-CN.md)

# Memory Court

**Count sources, not voices.**

Memory Court replays how memory policies evaluate the same evidence. Change
one exhibit and follow each judge's verdict back to its sources. Four
fictional cases cover a software release, a market rumor, a retracted paper,
and a deadline that three agent websites pass along.

<img src="docs/images/replay.png" alt="The release replay at exhibit 7. The CI record is withdrawn and its dependent reports fade. Headcount still says Ship, while Provenance says Hold.">

## Try it

Live demo — [aaaa255.github.io/memory-court](https://aaaa255.github.io/memory-court/)

To run locally, use Node.js 22 or newer (tested on 24) and Git.

```sh
git clone https://github.com/aaaa255/memory-court.git
cd memory-court
node scripts/serve.mjs
```

Open [the local site](http://127.0.0.1:8080/). **No `npm install`. No API keys. No build step.**
Only the optional [court clerk](#ask-the-clerk) needs a key, and it uses yours.

## What you can do

- **Replay** a case one exhibit at a time. Point at a verdict to light up the reports it rests on.
- **Try a what-if** by withdrawing, removing, or changing the basis of an exhibit and finding where the timeline branches.
- **Read an appeal and compare judges.** At checkpoints, compare the verdict with the case author's answer. The leaderboard aggregates all base cases and variants.
- **Ask the clerk** to walk you through any of this, or to weigh reports of your own.
- **Check two AI sites** on the [Agent web](https://aaaa255.github.io/memory-court/#/web) page. When two sites give you the same answer, a short scene shows whether that is one source or two: can one ask the other, or can both ask a third? It covers every site in the challenge's [directory of agentic websites](https://github.com/cognizant-ai-labs/agentic-web/blob/main/docs/agentic_websites.md) and goes by the network files they publish, which say whom a site can ask, not whom it asked.

<img src="docs/images/web.png" alt="The Agent web page. Under the headline Two AIs agree, It may be one source, two robots, Spare Hours and Deadline Desk, have each answered the visitor. A red line shows that Spare Hours can ask Deadline Desk, so one answer is crossed off and a stamp says 1 source. Below stands one small robot for each listed site, red if it can ask another.">

## Ask the clerk

Press **Clerk** in the top bar to open the court clerk, an AI assistant that
runs in your browser. Ask it to:

- explain a case, an exhibit, or a judge's rule;
- open a case at any exhibit, with any two judges side by side;
- try a what-if, then undo it;
- count the independent sources behind reports you describe, and show how each judge would rule;
- check whether two agent sites can share a source, and draw the link between them;
- ask two other agent sites when a contest closes, then count the sources behind their answers (see [Linked sites](#linked-sites)).

It cannot check whether a claim is true in the world, search the web, or
change the case library. New cases and judges still arrive as pull requests.

The clerk uses your own key for an AI provider, such as Otari, OpenRouter,
Google AI Studio, Groq, OpenAI, or Anthropic, or a model on your own computer,
such as one in Ollama or LM Studio. Add it under **⚙ AI model settings** in the
panel. For a provider without a button there, set its address under **Advanced
settings**; the page can reach the ones that
[`index.html`](index.html) lists in its security policy. A model on your own
computer must accept calls from this site: set `OLLAMA_ORIGINS` for Ollama, or
turn on **Enable CORS** in LM Studio, and allow access if your browser asks.
Your messages, and the case data the clerk reads, go
to the provider you choose. The key is saved in this browser for this site. To
remove it, delete the saved setup in the settings, then close the tab.

Other agent sites can call the clerk at its network URL,
`https://aaaa255.github.io/memory-court/memory_court`. They get three reads and
nothing that changes a page:

| Read | What it answers |
| --- | --- |
| `weigh_evidence` | How many independent sources are behind these reports? |
| `check_shared_source` | Can these two agent sites pass on each other's answers, or a third site's? |
| `read_case` | What is in this case, and where does each judge go wrong? |

To see a replay, their visitors open this site.

### Linked sites

The clerk can ask two other agentic websites, each only after you agree on a
consent card:

| Site | Network URL | What the clerk asks |
| --- | --- | --- |
| [Deadline Desk](https://deadline-desk-agent.pages.dev/) | `https://deadline-desk-agent.pages.dev/deadline_desk` | When an open contest closes, from its board of contests |
| [Spare Hours](https://spare-hours-agent.pages.dev/) | `https://spare-hours-agent.pages.dev/spare_hours` | The same question; Spare Hours asks Deadline Desk itself |

Ask Deadline Desk when a contest closes. Then ask Spare Hours the same, and
have the clerk count the sources: two sites give the same date, but Spare Hours
got it from Deadline Desk, so the court finds one independent source. Use two
messages. The runtime lets the clerk ask each site once per message, and Spare
Hours' own call to Deadline Desk counts.

Before any contact, the card shows the site's name, its host and the first 140
characters of the clerk's request. **Always allow** skips the card for that
host until you reload the page. A request is one short question: the clerk is
told never to put names, emails, phone numbers or booking codes in it, but the
runtime does not filter it, so check it on the card. The partner's network then
runs in this browser on your key. It reads its own site's data, through the
reads its bridge shares with this site or, for Deadline Desk, its own MCP
server, with no second card. A call costs more than the card's token estimate,
which counts only the request.

The clerk follows the [Worldwide Agentic Web](https://github.com/cognizant-ai-labs/agentic-web)
spec. Its network has two agents: `court_clerk` talks to you and works the page,
and hands any reports you describe to `source_counter`, the only agent that
weighs them. Their instructions are in [memory_court.hocon](memory_court.hocon),
and their tools are page actions in [site-actions.js](site-actions.js). See the
[architecture map](docs/architecture.md#the-court-clerk) for how they reach the
engine. After you change the HOCON file or
[agent-manifest.json](agent-manifest.json), rebuild the network file with the
agentify-website skill from a clone of that repository:

```sh
node <agentic-web>/skills/agentify-website/scripts/build_network.mjs memory_court.hocon --manifest agent-manifest.json
```

To check the site against the specification, run the conformance check from the
same clone. Give it the published site, or a local copy served by
`node scripts/serve.mjs`. Its page check needs Chrome or Chromium.

```sh
node <agentic-web>/conformance/check_site.mjs https://aaaa255.github.io/memory-court/
node <agentic-web>/conformance/check_site.mjs http://127.0.0.1:8080/ --local-site
```

## Why this matters

| <img src="docs/images/why-echo.svg" width="220" alt="Three hollow dots, each linked back to the same solid dot."> | <img src="docs/images/why-self-report.svg" width="220" alt="A solid dot with an arrow that loops back to itself."> | <img src="docs/images/why-retraction.svg" width="220" alt="A struck-out square source. The two reports that cite it fade, and a red dot links back to it from below."> |
| :-- | :-- | :-- |
| **Echo.** Several reports can repeat the same source and give a false impression of independent confirmation. | **Self-report.** A contributor saying they ran a test provides a claim about their own work. | **Retraction.** When a record is withdrawn, judgments that depend on it need to be reconsidered. |

See the [failure zoo](docs/failure-zoo.md) for all eight error labels and replay examples.

## Contribute in 15 minutes

| Start here | Time | Code |
| --- | --- | --- |
| Report a confusing verdict | 5 minutes | None |
| [Write a short case](docs/write-a-case.md) | 15–60 minutes | JSON only |
| Review or translate a case | 20–30 minutes | None |
| [Add a judge](docs/add-a-judge.md) | 1–2 hours | A small JavaScript function |

Read [CONTRIBUTING](CONTRIBUTING.md) before your first pull request.

## Commands

| Task | Direct command | npm script |
| --- | --- | --- |
| Run tests | `node --test` | `npm test` |
| Validate the case library | `node scripts/validate.mjs [--cases-dir <dir>]` | `npm run validate` |
| Print the leaderboard | `node scripts/rank.mjs [--cases-dir <dir>]` | `npm run rank` |
| Serve the site locally | `node scripts/serve.mjs [--port <number>]` | `npm run serve` |
| Refresh the agent web map | `node scripts/map-agent-web.mjs [--directory <file or url>] [--out <file>]` | `npm run map` |

`--cases-dir` points to another folder with an `index.json`; the default is
`cases/`. The default port is 8080. Each script explains its options with
`--help`.

## Project layout

```text
memory-court/
├── index.html
├── site.js               the clerk's panel
├── site-actions.js       the clerk's tools on this page
├── memory_court.hocon    the clerk's instructions
├── agent-manifest.json
├── bridge/               the reads other agent sites may call
├── runtime/              the assistant runtime, Apache-2.0
├── cases/
├── data/                 the agent web map
├── docs/
├── scripts/
├── src/
│   ├── agent/
│   ├── engine/
│   └── ui/
└── test/
```

See the [architecture map](docs/architecture.md) for the path from an exhibit to a rendered verdict.

## Roadmap

- You be the judge. Submit a verdict before the checkpoint answer appears.
- Edit cases directly in the browser.
- Light up everything that rests on an exhibit.
- Add an offline LLM judge adapter that archives results and labels them AI-run.
- Add adapters for real agent memory frameworks.

## Community

Read the [Code of Conduct](CODE_OF_CONDUCT.md) and [security reporting policy](SECURITY.md).

Contact — [GitHub Discussions](https://github.com/aaaa255/memory-court/discussions). Maintainer: [@aaaa255](https://github.com/aaaa255).

### Contributors

Thanks to the people who write, review, translate, and test cases.

- [@aaaa255](https://github.com/aaaa255) — maintainer

Your name joins this list when your first change is merged. GitHub also keeps the [full contributor graph](https://github.com/aaaa255/memory-court/graphs/contributors).

## License

[MIT](LICENSE). The assistant runtime in `runtime/` comes unchanged from
[agentic-web](https://github.com/cognizant-ai-labs/agentic-web) under the
[Apache License 2.0](runtime/LICENSE.txt).
