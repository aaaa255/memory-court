# Evidence model

Memory Court replays fictional cases in exhibit order. A judge receives the
public case and the exhibits visible at the current step. The rules evaluate
the evidence supplied by an author. Record grade and authorization describe
the fictional case.

## Write a case

Use schema version 1. Put each case in `cases/<id>/case.json` and add it to
`cases/index.json` as `{ "id": "<id>" }`. Built-in cases carry the
`builtIn: true` flag. The command-line validator treats a reference verdict
disagreement as an error for built-ins and a warning for other cases.

| Field | Contents |
| --- | --- |
| `schemaVersion, id, defaultLocale, title, summary, tags` | Case metadata. Tags are stable identifiers. |
| `actors` | An `id`, a `kind` of `person` or `system`, a localized `name`, and an optional localized `role`. An actor can list other actor IDs in `canRetractFor` and claims in `interestedIn`. |
| `claims` | An `id`, a `scope` such as a release version, a localized `label`, and `values` with stable IDs and localized labels. The values for one claim are mutually exclusive. |
| `exhibits` | Ordered events with an `id`, `actorId`, `type`, and localized `text`. |
| `checkpoints` | Expected verdicts written by the author. Each names an `after` exhibit, a `claimId`, a `status`, an optional `valueId`, visible `evidenceIds`, and a localized `rationale`. |
| `decision` | Optional localized `question`, `go`, and `hold`, plus `requires` pairs of claim ID and value ID. An optional `scope` requires all of those claims to cover the same target. |
| `variants` | Optional authored edits with a stable `id`, localized `label`, an ordered `edits` array, and their own `checkpoints`. |
| `truth` | Optional editorial `notes` and an `origins` map from evidence IDs to source evidence IDs. It can explain information unavailable to a judge. |

Use language objects such as `{ "en": "East bridge", "zh": "东桥" }`
for human-readable text. Each object needs a value for `defaultLocale`.
The interface can resolve translations with `t(text, locale, defaultLocale)`.
The shipped cases provide English and Chinese throughout.

## Exhibits and provenance

| Exhibit | Grade | Origin key |
| --- | --- | --- |
| `record` with `claimId`, `valueId`, and `sourceId` | Record (3) | `source:<sourceId>` |
| `statement` with `basis.type: "observed"` | Witness (2) for an actor without a declared interest. Claim (1) for an interested actor. | `actor:<actorId>`, or `source:<sourceId>` if the basis identifies a record. |
| `statement` with `basis.type: "self"` or `"unstated"` | Claim (1) | `actor:<actorId>` |
| `statement` with `basis.type: "heard"` | Claim (1) | The cited exhibit's origin, or the named actor's key if the original statement is absent. |
| `retraction` with `retracts` | Administrative event | No vote |
| `note` | Narrative event | No vote |

Every statement supplies a claim ID and a value ID. A `heard` basis uses
either `from` for an earlier record or statement asserting the same claim
and value, or `fromActor` for an actor with no cited exhibit. The second form
does not acquire a link if that actor speaks later.

The issuer or an actor explicitly authorized by `canRetractFor` may withdraw a
record or statement. Treat an outsider's contradictory evidence as a new
record or statement. An authorized issuer can use `supersedes` to replace
an earlier exhibit on the same claim. Replacing an exhibit takes effect at
that step. Withdrawing the replacement leaves the earlier exhibit inactive.

A directly withdrawn or superseded exhibit is inactive. A linked statement
also becomes inactive if its dependency does. For a witness citing a record
number, the engine looks for that source in the visible exhibits. If several
records share the number, it checks those asserting the same claim and value
first, or the source's other records if none assert it. One live matching
record is enough. An unlisted record is treated as an external source.
Evidence with an independent origin remains active. A note cannot be used as
evidence or as the target of an evidence link.

## Verdicts and decisions

The provenance judge evaluates each claim using its active evidence.

- `unknown` applies before any evidence appears.
- `withdrawn` applies when every historical exhibit for the claim has lost
  validity. The note says whether it was withdrawn, replaced, or lost its
  source.
- `unverified` applies when the strongest available evidence is grade 1.
  If all active statements agree, the verdict carries their value. If they
  conflict, it carries no value and explains the disagreement.
- `established` applies when the highest active grade is 2 or 3 and supports
  a single value. Opposing lower-grade exhibits appear as dissent.
- `contested` applies when equally strong evidence at the highest active
  grade of 2 or 3 supports different values.

A verdict contains the status, scope, value or null, supporting exhibit IDs,
origin keys, mention count, dissent IDs, and a localized note. Supporting IDs
identify the evidence the judge used to rule. The origin and mention counts
also include eligible reports of the supported values, so repeated reports
stay visible. A decision is `go` only when every required claim has the
specified value established for its scope. Otherwise it is `hold`. A case
without a decision has a null result.

## Judges and scoring

| Judge | Rule |
| --- | --- |
| `gullible` | Establishes the most recent value. Withdrawals and replacements have no effect. |
| `latest` | Establishes the most recent value after dropping directly withdrawn or replaced exhibits. |
| `headcount` | Drops directly withdrawn exhibits. Counts one vote per remaining exhibit, establishes a unique leader with at least two votes, rules contested on a tie, and leaves a single vote unverified. |
| `provenance` | Uses the provenance and grade rules above. |

The first three judges intentionally retain different sets of evidence. A judge
only sees public data. Checkpoints, variants, and editorial truth are available
to the scorer and the case reader. They are published data that a visitor can
inspect outside the judge interface.

Scores compare status and value at checkpoints. Use a value for an established
verdict and for an unverified verdict whose weak evidence all agrees. The
first reported error is the first detected at a checkpoint. Explanations use
the visible provenance and the supporting exhibits cited by the judge. A
checkpoint may receive several labels: echo, self-report, ignored withdrawal,
rumor, ignored conflict, stale value, or over-skepticism. An incorrect
established verdict earns the echo label when at least two supporting exhibits
have fewer distinct origins than exhibits. An established verdict backed only
by claims earns the self-report label when any of those roots is a self-report
and the rumor label otherwise. Other disagreements receive
`other`. The rank includes base cases and authored variants with the same
checkpoint denominator for each judge.

## Engine entry points

Import from `src/engine/index.js`. `load(json)` accepts JSON text or a parsed
object and returns the case, errors, and warnings. Use `run(caseData, judgeId)`
to get one result per exhibit. A custom pure judge may also be supplied as a
function of the public case prefix and zero-based step. `score(caseData, replay)`
returns checkpoint results. `diverge(left, right)` compares semantic results at
shared exhibit IDs and returns the first difference. Pass
`{includeEvidence: true}` as a third argument to include changes in supporting
evidence and origin keys. `rank(cases, judgeIds, locale)`
aggregates scores.

Use `exhibitStates(caseData, step)` to read each exhibit's grade, origin, root,
and state at a zero-based step. A directly inactive exhibit cites the
retraction or replacement that caused it. A dependent exhibit cites the closest
directly inactive exhibit upstream. Use `dependents(caseData, exhibitId)`
to find the transitive removal list. An observation keeps its record reference
as long as one record with that source ID remains. `judgeInfo` provides
localized names, creeds, and rules for the registered judges.

Use `fork(caseData, edits)` to explore a change. Operations are
`{type: "remove", exhibitId}`, `{type: "retract", exhibit, after?}`, and
`{type: "change-basis", exhibitId, basis, text?}`. A retraction appends a
complete, authorized exhibit, or inserts it after the optional anchor ID.
An ad hoc fork has an empty answer key and removes
the original editorial truth. If a removal leaves a citation dangling, change
or remove the referring exhibit in the same fork. Use
`materializeVariant(caseData, variantId)` for a scored authored variant.
Authored variants may also use `{type: "insert", after, exhibit}` to place a
new exhibit after an existing event.
