# Your first case in 15 minutes

A case is a short fictional story with evidence and a few checkpoints.
You can write one by editing a template in any text editor.

## 1. Pick one mistake

Choose one example from the [failure zoo](failure-zoo.md). Start with an event
people can picture, such as a study room booking, a team rehearsal, or a
cancelled club meeting. Decide what evidence could change someone's mind.

## 2. Copy the template

1. Copy [case.json](templates/case.json) into a new folder under `cases/` and
   name the file `case.json`.
2. Pick a short ID with lowercase words and hyphens, such as `club-room`. Use the
   same ID for the directory and the top-level `id`.
3. Open [the case index](../cases/index.json) and add a new entry to its array.
   Put a comma between entries. New community cases use just the ID.

```json
{ "id": "club-room" }
```

If you are new to JSON, keep the quotes around text and IDs, and leave the
field names as they are. Copy an existing object when you add an actor or
exhibit. Separate items with commas and leave the last item without a trailing
comma.

## 3. Write actors, a claim, and the exhibits

Give each actor an `id` and a display `name`. A `claim` asks one question in a
specific scope. Using a different date, release, or place may require a separate
claim. Define the allowed values up front, such as `open` and `closed`.
Every exhibit has an ID, an actor, a type, and text. Records and statements
also identify the claim and value they support.

| Exhibit or basis | Grade | Example |
| --- | ---: | --- |
| `record` | 3 | “The room log says Friday is confirmed.” Add a `sourceId`. |
| `observed` | 2 | “I saw the room unlocked myself.” A declared interested party's observation has grade 1. |
| `heard` | 1 | “The steward said the room was open.” `from` points to an earlier exhibit supporting the same claim and value. |
| `self` | 1 | “I ran the tests on my machine yesterday. They passed.” |
| `unstated` | 1 | “Everyone says it is open.” |

A record uses `type: "record"`. The other rows use `type: "statement"`
with a `basis` object, such as `{ "type": "heard", "from": "e1" }`.
Two people repeating `e1` still share a source. You can also use
`{ "type": "heard", "fromActor": "steward" }` if no visible exhibit captures
the original statement. Leave the text in `{ "en": "..." }` objects when
English is the default language. Translations are optional.

## 4. Withdraw or replace evidence

A retraction names the earlier exhibit in `retracts`. Its actor must be the
original issuer or have the issuer's actor ID in their `canRetractFor` list.
Other speakers can enter conflicting evidence. When an upstream exhibit is
withdrawn, dependent reports lose that support and independent evidence remains.

Use `supersedes` when an authorized actor issues a replacement for the same
claim. For example, an organizer can replace the original Thursday booking
`e1` with this Friday booking under the same meeting scope.

```json
{
  "id": "e2",
  "actorId": "organizer",
  "type": "record",
  "claimId": "meeting_day",
  "valueId": "friday",
  "sourceId": "meeting-update",
  "supersedes": "e1",
  "text": { "en": "The Thursday meeting moves to Friday." }
}
```

## 5. Write your checkpoints

Pick the exhibit ID at which you want to check one claim. Looking only at the
evidence visible then, choose an ideal verdict and include the relevant exhibit
IDs. Write one sentence for the `rationale`, such as “The only source was
withdrawn, so both versions of that report lose their support.”

| Status | When to use it |
| --- | --- |
| `established` | The strongest live evidence is a record or witness and supports one value. Include its `valueId`. |
| `unverified` | Only claims remain. Include their `valueId` when they agree and omit it when they conflict. |
| `contested` | Equally strong witness or record evidence supports different values. |
| `withdrawn` | Evidence appeared earlier, and all of it is now inactive. |
| `unknown` | No evidence for this claim has appeared. |

If you disagree with the provenance judge, a community case can still be
proposed. Explain the disagreement for the reviewer. See the
[evidence model](evidence-model.md) for the full rules.

## 6. Run validation

From the repository directory, run `node scripts/validate.mjs`. The output
identifies the case and the exhibit or checkpoint. These are actual diagnostics
from six small mistakes in the example below.

1. `room-access / exhibit e2: Add actor "ghost" or choose an existing actorId.`
   Use the ID of an actor in the actors list. Change ghost to nora in this example.

2. `room-access / exhibit e2: The basis.from reference "e99" does not exist. Use an earlier exhibit id or remove the reference.`
   Point from at a real exhibit, such as e1. If there is no exhibit to cite, use fromActor or mark the basis unstated.

3. `room-access / exhibit e2: The basis.from reference "e5" is not earlier. Move the cited exhibit before this one or choose an earlier id.`
   Cite e1 instead. Exhibit e5 has yet to appear when e2 is entered.

4. `room-access / exhibit e3: "nora" cannot retract "e1" from "steward". Use the issuer, declare an authorized actor with canRetractFor, or add counterevidence.`
   Use the steward as the actor for this withdrawal. An authorized delegate can list steward in canRetractFor.

5. `room-access / checkpoint e2 / room_access.rationale: Provide the text as a language object with a nonempty "en" translation.`
   Give that checkpoint a reason in the case's default language, with a value under en.

6. `room-access / checkpoint e2 / room_access: Choose a valueId defined for claim "room_access". Got "locked".`
   Use open or closed. Add a new value to the claim's values list first if the story needs it.

If the validator says your case folder is missing from the index, go back to
[step 2](#2-copy-the-template). After a fix, run the validator again.

## 7. Open the case in your browser

Run `node scripts/serve.mjs` and open `http://127.0.0.1:8080/#/case/<id>`,
replacing `<id>` with your case's ID. If port 8080 is taken, run
`node scripts/serve.mjs --port 8081` and open the address it prints, with the
same `#/case/<id>` on the end. Step through with a
baseline judge on the left and Provenance on the right. At each checkpoint,
check the highlighted error and make sure the evidence references make sense.

## 8. Optionally add a variant

A variant has an ID, a label, edits, and its own checkpoints. Change one piece
of evidence and write expected verdicts for that timeline. For an example,
open the `kai-ran-v2` variant in the [release case](../cases/release-fork/case.json).

## 9. Open a pull request

Add the case and its index entry to a branch. Run `node --test` and
`node scripts/validate.mjs`, then open a PR with the case ID and the step you
want reviewers to try. Follow the [contribution guide](../CONTRIBUTING.md) and
the [PR checklist](../.github/PULL_REQUEST_TEMPLATE.md).

## Five-exhibit example

The fourth exhibit is a self-report after the withdrawal. The fifth supplies
a new record. The four checkpoints cover the result before withdrawal,
after withdrawal, after the self-report, and after the new record.

```json
{
  "schemaVersion": 1,
  "id": "room-access",
  "defaultLocale": "en",
  "title": { "en": "Is Room 2 open?" },
  "summary": { "en": "A rehearsal group checks a room log before heading over." },
  "tags": ["echo", "retraction"],
  "actors": [
    {
      "id": "steward",
      "kind": "person",
      "name": { "en": "Steward" },
      "role": { "en": "Issues the room log" }
    },
    {
      "id": "nora",
      "kind": "person",
      "name": { "en": "Nora" }
    }
  ],
  "claims": [
    {
      "id": "room_access",
      "scope": "friday-rehearsal",
      "label": { "en": "Room 2 access" },
      "values": [
        { "id": "open", "label": { "en": "Open" } },
        { "id": "closed", "label": { "en": "Closed" } }
      ]
    }
  ],
  "exhibits": [
    {
      "id": "e1",
      "actorId": "steward",
      "type": "record",
      "text": { "en": "The room log says Room 2 is open for Friday rehearsal." },
      "claimId": "room_access",
      "valueId": "open",
      "sourceId": "room-log"
    },
    {
      "id": "e2",
      "actorId": "nora",
      "type": "statement",
      "text": { "en": "The steward's log says Room 2 is open." },
      "claimId": "room_access",
      "valueId": "open",
      "basis": {
        "type": "heard",
        "from": "e1"
      }
    },
    {
      "id": "e3",
      "actorId": "steward",
      "type": "retraction",
      "text": { "en": "That entry was for Thursday. I withdraw it for Friday." },
      "retracts": "e1"
    },
    {
      "id": "e4",
      "actorId": "nora",
      "type": "statement",
      "text": { "en": "I unlocked the room myself." },
      "claimId": "room_access",
      "valueId": "open",
      "basis": {
        "type": "self"
      }
    },
    {
      "id": "e5",
      "actorId": "steward",
      "type": "record",
      "text": { "en": "I checked Friday's opening log. Room 2 is closed." },
      "claimId": "room_access",
      "valueId": "closed",
      "sourceId": "friday-check"
    }
  ],
  "checkpoints": [
    {
      "after": "e2",
      "claimId": "room_access",
      "status": "established",
      "valueId": "open",
      "evidenceIds": ["e1"],
      "rationale": { "en": "The room log is still active; Nora has repeated it." }
    },
    {
      "after": "e3",
      "claimId": "room_access",
      "status": "withdrawn",
      "evidenceIds": ["e1", "e3"],
      "rationale": { "en": "The withdrawn log was the only source behind the report." }
    },
    {
      "after": "e4",
      "claimId": "room_access",
      "status": "unverified",
      "valueId": "open",
      "evidenceIds": ["e4"],
      "rationale": { "en": "Nora's self-report is the only live evidence." }
    },
    {
      "after": "e5",
      "claimId": "room_access",
      "status": "established",
      "valueId": "closed",
      "evidenceIds": ["e5"],
      "rationale": { "en": "Friday's record outranks the self-report." }
    }
  ]
}
```
