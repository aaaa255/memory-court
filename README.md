English | [简体中文](README.zh-CN.md)

# Memory Court

**Count sources, not voices.**

Memory Court replays how memory policies evaluate the same evidence. Change
one exhibit and follow each judge's verdict back to its sources. Three
fictional cases cover a software release, a market rumor, and a retracted paper.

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

## What you can do

- **Replay** a case one exhibit at a time. Point at a verdict to light up the reports it rests on.
- **Try a what-if** by withdrawing, removing, or changing the basis of an exhibit and finding where the timeline branches.
- **Read an appeal and compare judges.** At checkpoints, compare the verdict with the case author's answer. The leaderboard aggregates all base cases and variants.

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

## For ECWoC 2027 contributors

1. Pick an unassigned issue labeled `good first issue` or `no-code`.
   Browse [good first issues](https://github.com/aaaa255/memory-court/issues?q=is%3Aissue+is%3Aopen+label%3A%22good+first+issue%22) or [no-code issues](https://github.com/aaaa255/memory-court/issues?q=is%3Aissue+is%3Aopen+label%3Ano-code).
2. Comment on it to claim it, then follow [CONTRIBUTING](CONTRIBUTING.md#claim-an-issue) from there to your pull request.

## Commands

| Task | Direct command | npm script |
| --- | --- | --- |
| Run tests | `node --test` | `npm test` |
| Validate the case library | `node scripts/validate.mjs [--cases-dir <dir>]` | `npm run validate` |
| Print the leaderboard | `node scripts/rank.mjs [--cases-dir <dir>]` | `npm run rank` |
| Serve the site locally | `node scripts/serve.mjs [--port <number>]` | `npm run serve` |

`--cases-dir` points to another folder with an `index.json`; the default is
`cases/`. The default port is 8080. Each script explains its options with
`--help`.

## Project layout

```text
memory-court/
├── index.html
├── cases/
├── docs/
├── scripts/
├── src/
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

[MIT](LICENSE)
