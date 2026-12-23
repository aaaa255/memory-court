English | [简体中文](README.zh-CN.md)

# Memory Court

**Count sources, not voices.**

Two friends and an AI all tell you the same thing. Is that three sources, or
one? Paste what you heard, from one line to a whole group chat, and Memory Court
leads every voice back to its source. It runs in your browser, with no key, and
nothing you paste is uploaded.

<img src="docs/images/home.png" alt="The home page. Its box shows an example chat, and the three who speak in it, Ana, Bo and an AI, sit behind the box. Red lines lead from the AI to Bo and from Bo to Ana, in red: three voices, one source. Below are six tiles, one for each thing the site does.">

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

- **Count your own sources.** Paste one line or a whole chat into the box on the home page, which shows an example until you click it. The box shows who speaks, who got it from whom, and how many sources that leaves. It goes by rules, not by an AI, reads English and Chinese, and knows how WhatsApp, Telegram, Slack, Discord and WeChat lay out a copied chat. Rules miss things, so **Look closer** opens the [Count](https://aaaa255.github.io/memory-court/#/count) page, where you correct what it read or list everybody yourself. When someone hasn't said how they know, the page tells you whom to ask, and the count says "at most". When someone says something else, such as another day, that answer gets its own count. The box only counts, so a question you type there goes to the clerk.
- **Check two AI sites** on the [AI map](https://aaaa255.github.io/memory-court/#/web). When two sites give you the same answer, pick them there, and a line shows whether that may be one source: can one ask the other, or can both ask a third? The map covers every site in the challenge's [directory of agentic websites](https://github.com/cognizant-ai-labs/agentic-web/blob/main/docs/agentic_websites.md) and goes by the network files they publish, which say whom a site can ask, not whom it asked.

<img src="docs/images/web.png" alt="The AI map, under the headline Two AIs agree. One source? A red arrow marked asks leads from the robot Spare Hours to the robot Deadline Desk, the red one, and a stamp says 1 source. Behind them, a small robot stands for each listed site, with lines between sites that can ask each other: 123 of 260 can ask another.">

- **Replay a case** one exhibit at a time. Four AI memory policies, the judges, rule on the same evidence in four fictional cases: a software release, a market rumor, a retracted paper, and a deadline that three agent websites pass along. The faces beside a verdict are the reports it rests on, and pointing at it lights them up.
- **Try a what-if** by withdrawing, removing, or changing the basis of an exhibit and finding where the timeline branches.
- **Read an appeal and compare judges.** At checkpoints, compare the verdict with the case author's answer. The [Judges](https://aaaa255.github.io/memory-court/#/judges) page adds up all cases and variants.

<img src="docs/images/replay.png" alt="The release replay at exhibit 7. The CI record is struck out, and the three people who repeated it turn gray. Headcount still counts those three and says Ship, while Provenance says Hold.">

## Ask the clerk

Press **Ask the clerk** in the top bar to open the court clerk, an AI assistant that
runs in your browser. Ask it to:

- count the independent sources behind messages you paste or reports you describe, and show how each judge would rule. On the home and Count pages it also draws them in the counter, where you can correct them or undo it;
- explain a case, an exhibit, or a judge's rule;
- open a case at any exhibit, with any two judges side by side;
- try a what-if, then undo it;
- check whether two agent sites can share a source, and draw the link between them;
- ask two other agent sites when a contest closes, then count the sources behind their answers (see [Linked sites](#linked-sites)).

It cannot check whether a claim is true in the world, search the web, or
change the case library. New cases and judges still arrive as pull requests.

The clerk uses your own key for an AI provider, such as Otari, OpenRouter,
Google AI Studio, Groq, OpenAI, or Anthropic, or a model on your own computer,
such as one in Ollama or LM Studio. The panel asks for it first, and keeps it
under **⚙ AI model settings**. For a provider without a button there, set its
address under **Advanced settings**; the page can reach the ones that
[`index.html`](index.html) lists in its security policy. A model on your own
computer must accept calls from this site: set `OLLAMA_ORIGINS` for Ollama, or
turn on **Enable CORS** in LM Studio, and allow access if your browser asks.
Your messages, and what the clerk reads from the page, such as the voices you
listed on the Count page, go to the provider you choose. The key is saved in this
browser for this site. To remove it, delete the saved setup in the settings,
then close the tab.

### Let your own agent ask

Other agent sites can call the clerk at its network URL,
`https://aaaa255.github.io/memory-court/memory_court`: add it to the tools in
your agent's HOCON file. The page
[For agents](https://aaaa255.github.io/memory-court/#/agents) plays what they can
ask, with the answers they get. They have three reads and nothing that changes a
page:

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

| <img src="docs/images/why-echo.svg" width="220" alt="Two people and a robot, each linked by a red line to the same person."> | <img src="docs/images/why-self-report.svg" width="220" alt="A robot says its work is done, and an arrow leads from that back to the robot."> | <img src="docs/images/why-retraction.svg" width="220" alt="A struck-out record. The two people who repeated it turn gray, and the record that withdrew it links back to it."> |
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
| Refresh the AI map | `node scripts/map-agent-web.mjs [--directory <file or url>] [--out <file>] [--places]` | `npm run map` |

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
├── data/                 the AI map's sites and links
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
