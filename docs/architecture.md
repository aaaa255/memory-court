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

## Data flow

```mermaid
flowchart TD
    json["case JSON"] -->|"load()"| valid["validated case"]
    edits["what-if edits"] -->|"fork()"| valid
    valid -->|"publicView()"| prefix["public evidence prefixes"]
    prefix -->|"run(judge)"| verdicts["step-by-step verdicts"]
    valid -->|checkpoints| score["score()"]
    verdicts --> score
    score --> appeals["appeals and leaderboard"]
    verdicts --> model["browser view model"]
    model --> page["evidence graph, bench, stamps, and citations"]
```

A what-if edit uses `fork()` to create a new case and sends it through the
same replay pipeline. An authored variant has its own checkable answers.

## Design rules

- Zero dependencies and no build step. Browser and Node.js import the same
  engine modules.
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
on a push to main or a manual run.
