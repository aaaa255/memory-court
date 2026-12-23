# Contributing

You do not need to know JavaScript to contribute. A confusing verdict, a
translation, and a second reading of a case are all useful contributions.

```mermaid
flowchart LR
    claim["Open or claim an issue"] --> change["Branch and make one change"]
    change --> checks["Run the tests and validator"]
    checks --> pr["Open a pull request"]
    pr --> merged["Squash-merged and credited"]
    pr -.->|changes requested| change
```

## Choose a contribution

| Contribution | Time | Code | Where to work |
| --- | --- | --- | --- |
| Report a confusing verdict or bug | 5 minutes | No | Open an issue. Include the case, step, and judges if relevant. |
| Report a chat the home page misreads | 5 minutes | No | Open an issue with a made-up chat like it, and what the page should read. To fix it, add that chat to `test/fixtures/talk.json` and change a rule in `src/agent/phrases.js`. |
| Act as a second judge and review a case | 20 minutes | No | Read the proposed `cases/<id>/case.json` and leave review notes on its PR. |
| Translate a case or the interface | 30 minutes | No | Add a language field in `cases/<id>/case.json` or edit the corresponding file in `src/ui/locales/`. |
| [Write a case](docs/write-a-case.md) | 15–60 minutes | No, just JSON | Add `cases/<id>/case.json` and an entry in `cases/index.json`. |
| [Add a judge](docs/add-a-judge.md) | 1–2 hours | A little JavaScript | Write a module in `src/engine/judges/` and register it in that directory's `index.js`. |
| Improve the interface or accessibility | Varies | Yes | Work in `src/ui/` and verify the relevant view in a browser. |

## Open or claim an issue

Look through the [open issues](https://github.com/aaaa255/memory-court/issues)
and comment on an unassigned one with what you plan to do. If none covers your
idea, open an issue for it, or send a small fix as a pull request straight away.
A maintainer will assign the issue and aims to respond within two days. Work on
one issue at a time. If an assigned issue has no activity for seven days, it
will be released so someone else can try it. Leave a short update if you need
more time.

## Set up the project

1. Use Node.js 22 or newer and Git.
2. Fork the repository on GitHub and clone your fork. Open a terminal in the cloned directory.
3. Run `node scripts/serve.mjs` and open [the local site](http://127.0.0.1:8080/).

You can also open your fork in GitHub Codespaces. The
[dev container](.devcontainer/devcontainer.json) uses Node.js 24 and forwards
port 8080. Open the forwarded port after starting the server.

## Before opening a pull request

1. Run `node --test`.
2. Run `node scripts/validate.mjs`.
3. Open your case or the affected view in a browser. For a case, inspect the
   exhibits and checkpoints with two judges, including the provenance judge.

Use a branch such as `case/<id>`, `judge/<id>`, or `fix/<topic>`. Write a
short imperative commit message, such as `Add room access case`. Keep your PR
to one change and link the issue it addresses.

Push the branch to your fork, then open a pull request against `main` in this
repository. The template asks for the checks you ran and where a reviewer can
see your change.

## Case guidelines

- Write fictional stories. Keep real people, companies, and events out of cases.
- Keep medical, legal, and financial advice out of case text.
- Base ideal verdicts on evidence the judge can see at that checkpoint.
- Give each checkpoint a one-sentence `rationale` citing the relevant exhibits.
- Supply text for the default locale. Chinese and other translations are optional.

## Code guidelines

- Keep the project dependency-free. Open an issue to discuss any proposed dependency.
- Render case text via `textContent` or text nodes.
- Keep Node-only APIs out of `src/engine/`. Follow [.editorconfig](.editorconfig).

## AI assistance

AI assistance is welcome when disclosed in the PR. Name the tool and what
it helped with. Read the changes, run the checks yourself, and describe what
you verified. Batch-generated PRs are not accepted.

## Review and merge

A maintainer checks the PR against its issue, reviews the changes and test
results, and may ask a second reviewer to check a case's ideal verdicts.
CI must pass. If a reviewer asks for a change, reply in the thread and push a
follow-up commit to the same branch. Re-run the checks affected by the change
and note the results. Maintainers squash-merge approved PRs.

Contributors are credited in the [README](README.md#contributors). Please
follow the [Code of Conduct](CODE_OF_CONDUCT.md) in all project spaces.
