# Add a judge

A judge is a pure function. It uses only the exhibits visible at the current
step and returns one verdict per claim, plus a decision if the case defines one.

```js
(publicCase, step) => ({ verdicts, decision })
```

`step` is zero-based. The replay engine supplies the public case prefix up to
that step. Later exhibits, checkpoint answers, and hidden truth are unavailable
to the judge. Keep the module independent of the filesystem, network, DOM, and
Node-specific APIs.

## Start with the shared helpers

Read [common.js](../src/engine/judges/common.js). `judgeClaims` runs your rule
on each claim and uses the resulting verdicts for any case decision.
`makeVerdict` builds a verdict with citations, origin counts, dissent, and a
localized note. You can also use `byValue` and `noEvidence` from the same
module.

## What a judge returns

`run()` checks your judge's answer at every step. It stops at the first
problem and names the exhibit, the claim, and the field to fix. The shared
helpers fill in every field for you.

| Field | What it holds |
| --- | --- |
| `verdicts` | One verdict per claim, keyed by claim ID. |
| `decision` | `"go"` or `"hold"` when the case defines a decision, otherwise `null`. `judgeClaims` works it out from the verdicts. |
| `status` | `established`, `unverified`, `contested`, `withdrawn`, or `unknown`. |
| `valueId` | The value the judge settles on, or `null`. |
| `scope` | The claim's own scope, which `makeVerdict` copies. The case's decision can only go ahead when it matches. |
| `support`, `dissent` | IDs of the exhibits for and against the value. `makeVerdict` takes the exhibits and stores their IDs. Either list can be empty. |
| `origins`, `mentionCount` | The distinct origins behind the value and how many exhibits mention it. `makeVerdict` counts them. |
| `note` | The reason, as text by language. English is required, such as `{ "en": "..." }`; where another language is missing, the page shows the English. |

The leaderboard compares only `status` and `valueId` with each checkpoint.
The replay shows the rest: the exhibits a judge cites, the sources behind
them, and the note.

## Example policy

The following is a starting point for `src/engine/judges/distinct-sources.js`.
It counts distinct live origins for each value. It still gives a self-report
the same vote as a record, so it can be fooled by two interested parties.
Its texts are in English only.

```js
import { STATUS } from "../model.js";
import { byValue, judgeClaims, makeVerdict, noEvidence } from "./common.js";

const localized = text => ({ en: text });

export const meta = {
  name: localized("The Distinct Sources"),
  creed: localized("Count origins, not repetitions."),
  rule: localized("Two different active origins establish a leading value. Ties are contested."),
};

function distinctSources(publicCase, step) {
  return judgeClaims(publicCase, step, (claim, facts, history) => {
    const active = history.filter(exhibit => !facts.get(exhibit.id).invalid);
    if (active.length === 0) return noEvidence(claim, facts, history);

    const totals = new Map([...byValue(active)].map(([valueId, exhibits]) => [
      valueId, new Set(exhibits.map(exhibit => facts.get(exhibit.id).origin)).size,
    ]));
    const highest = Math.max(...totals.values());
    const leaders = [...totals].filter(([, count]) => count === highest).map(([id]) => id);
    const support = active.filter(exhibit => leaders.includes(exhibit.valueId));
    const dissent = active.filter(exhibit => !leaders.includes(exhibit.valueId));
    const tied = leaders.length !== 1;
    const status = tied ? STATUS.CONTESTED : highest >= 2 ? STATUS.ESTABLISHED : STATUS.UNVERIFIED;
    const reason = tied ? "The leading values have equal numbers of origins."
      : highest >= 2 ? "At least two active origins back the leading value."
      : "Only one active origin backs the leading value.";

    return makeVerdict(claim, facts, {
      status,
      valueId: tied ? null : leaders[0],
      support,
      dissent,
      note: localized(reason),
    });
  });
}

export { distinctSources as "distinct-sources" };
```

## Register your policy

Add a namespace import like
`import * as distinctSources from "./distinct-sources.js";` to
[judges/index.js](../src/engine/judges/index.js). Add
`"distinct-sources": distinctSources` to the object passed to
`Object.entries`. The ID must match the module's named judge export.
Every registered module also exports `meta` with `name`, `creed`, and
`rule` objects. Each needs English (`en`). Chinese (`zh`) is welcome but
optional: where it is missing, the page shows the English.
The example is intentionally left unregistered.

Optionally, draw what your judge goes by. The built-in judges each have a
small drawing next to their creed and on the replay bench: a row of dots with
a ring around the report or reports the judge trusts. Add yours to
`JUDGE_MARKS` in [pictogram.js](../src/ui/components/pictogram.js), keyed by
the judge ID, on a 32 by 14 canvas. A judge without a drawing is shown by its
name alone.

## Test one success and one failure

Use the [engine tests](../test/engine.test.js) as a model. Run your judge with
`run(caseData, "distinct-sources")` and use the emitted exhibit IDs to find
the step you want. Check the verdict, value, and support IDs. A useful pair of
tests shows that repeating one origin adds no vote and that two weak self-reports
can still fool this particular policy.

If you add a case to test the judge, write its checkpoints independently of
the judge. Run `node --test`, `node scripts/validate.mjs`, and
`node scripts/rank.mjs`. Start `node scripts/serve.mjs` and open
<http://127.0.0.1:8080/#/judges>. The new judge will appear there and
in the replay selectors once registered.
