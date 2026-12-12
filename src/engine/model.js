export const GRADE = Object.freeze({ CLAIM: 1, WITNESS: 2, RECORD: 3 });

export const STATUS = Object.freeze({
  ESTABLISHED: "established",
  UNVERIFIED: "unverified",
  CONTESTED: "contested",
  WITHDRAWN: "withdrawn",
  UNKNOWN: "unknown",
});

export const ERROR_LABEL = Object.freeze({
  ECHO: "echo-as-corroboration",
  RUMOR: "rumor-as-fact",
  SELF: "self-report-as-fact",
  RETRACTION: "retraction-not-propagated",
  CONFLICT: "conflict-ignored",
  STALE: "stale-value",
  SKEPTICAL: "over-skeptical",
  OTHER: "other",
});

/** @typedef {Record<string, string>} LocalizedText */
/** @typedef {"established" | "unverified" | "contested" | "withdrawn" | "unknown"} Status */
/** @typedef {{id: string, label: LocalizedText}} ClaimValue */
/** @typedef {{id: string, scope: string, label: LocalizedText, values: ClaimValue[]}} Claim */
/** @typedef {{id: string, kind: "person" | "system", name: LocalizedText, role?: LocalizedText, canRetractFor?: string[], interestedIn?: string[]}} Actor */
/** @typedef {{type: "observed", sourceId?: string} | {type: "heard", from: string} | {type: "heard", fromActor: string} | {type: "self" | "unstated"}} Basis */
/** @typedef {{id: string, actorId: string, text: LocalizedText}} ExhibitFields */
/** @typedef {ExhibitFields & {type: "record", claimId: string, valueId: string, sourceId: string, supersedes?: string}} RecordExhibit */
/** @typedef {ExhibitFields & {type: "statement", claimId: string, valueId: string, basis: Basis, supersedes?: string}} StatementExhibit */
/** @typedef {ExhibitFields & {type: "retraction", retracts: string}} Retraction */
/** @typedef {ExhibitFields & {type: "note"}} NarrativeNote */
/** @typedef {RecordExhibit | StatementExhibit | Retraction | NarrativeNote} Exhibit */
/** @typedef {{question: LocalizedText, go: LocalizedText, hold: LocalizedText, scope?: string, requires: {claimId: string, valueId: string}[]}} Decision */
/** @typedef {{after: string, claimId: string, status: Status, valueId?: string, evidenceIds: string[], rationale: LocalizedText}} Checkpoint */
/** @typedef {{type: "remove", exhibitId: string} | {type: "retract", exhibit: Retraction, after?: string} | {type: "change-basis", exhibitId: string, basis: Basis, text?: LocalizedText}} Edit */
/** @typedef {Edit | {type: "insert", after: string, exhibit: Exhibit}} VariantEdit */
/** @typedef {{id: string, label: LocalizedText, edits: VariantEdit[], checkpoints: Checkpoint[]}} Variant */
/** @typedef {{schemaVersion: 1, id: string, defaultLocale: string, title: LocalizedText, summary: LocalizedText, tags: string[], actors: Actor[], claims: Claim[], exhibits: Exhibit[], decision?: Decision}} PublicCase */
/** @typedef {PublicCase & {checkpoints: Checkpoint[], variants?: Variant[], truth?: {notes?: LocalizedText, origins?: Record<string, string[]>}}} Case */
/** @typedef {{status: Status, scope: string, valueId: string | null, support: string[], origins: string[], mentionCount: number, dissent: string[], note: LocalizedText}} Verdict */
/** @typedef {{verdicts: Record<string, Verdict>, decision: "go" | "hold" | null}} Outcome */
/** @typedef {Outcome & {exhibitId: string}} ReplayStep */
/** @typedef {(caseData: PublicCase, step: number) => Outcome} Judge */

export function isEvidence(exhibit) {
  return exhibit?.type === "record" || exhibit?.type === "statement";
}
