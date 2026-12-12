import { STATUS, isEvidence } from "./model.js";

const isObject = value => value !== null && typeof value === "object" && !Array.isArray(value);
const nonempty = value => typeof value === "string" && value.trim().length > 0;
const isId = value => nonempty(value) && /^[a-z0-9][a-z0-9_.-]*$/i.test(value);

export function validateCase(data) {
  const errors = [];
  const name = isId(data?.id) ? data.id : "(case without a valid id)";
  const report = (path, message) => errors.push(`${name} / ${path}: ${message}`);
  if (!isObject(data)) {
    report("case", "Use a JSON object.");
    return errors;
  }

  function fields(value, allowed, path) {
    if (!isObject(value)) {
      report(path, "Use a JSON object.");
      return false;
    }
    for (const key of Object.keys(value)) {
      if (!allowed.includes(key)) report(path, `Remove the unsupported field "${key}".`);
    }
    return true;
  }

  function list(value, path) {
    if (Array.isArray(value)) return value;
    report(path, "Use a JSON array.");
    return [];
  }

  function entries(value, path) {
    const result = new Map();
    for (const [index, item] of list(value, path).entries()) {
      if (!isObject(item) || !isId(item.id)) {
        report(`${path}[${index}]`, "Give this item an id using letters, numbers, dots, underscores or hyphens.");
        continue;
      }
      if (result.has(item.id)) {
        report(`${path} ${item.id}`, "This id is already in use. Give each item a unique id.");
        continue;
      }
      result.set(item.id, item);
    }
    return result;
  }

  function localized(value, path) {
    if (!isObject(value) || !Object.hasOwn(value, data.defaultLocale) || !nonempty(value[data.defaultLocale])) {
      report(path, `Provide the text as a language object with a nonempty "${data.defaultLocale ?? "en"}" translation.`);
      return;
    }
    for (const [locale, text] of Object.entries(value)) {
      if (!isId(locale) || !nonempty(text)) report(path, "Use language keys with nonempty text values.");
    }
  }

  fields(data, [
    "schemaVersion", "id", "defaultLocale", "title", "summary", "tags", "actors",
    "claims", "exhibits", "checkpoints", "decision", "variants", "truth",
  ], "case");
  if (data.schemaVersion !== 1) report("schemaVersion", "Use schemaVersion 1.");
  if (!isId(data.id)) report("id", "Use a case id such as release-fork.");
  if (!isId(data.defaultLocale)) report("defaultLocale", "Use a language code such as en.");
  localized(data.title, "title");
  localized(data.summary, "summary");
  for (const tag of list(data.tags, "tags")) {
    if (!isId(tag)) report("tags", "Use tag ids such as retraction.");
  }

  const actors = entries(data.actors, "actor");
  const claims = entries(data.claims, "claim");
  const exhibits = entries(data.exhibits, "exhibit");
  const positions = new Map([...exhibits.keys()].map((id, index) => [id, index]));
  const valuesByClaim = new Map();

  for (const [id, actor] of actors) {
    const path = `actor ${id}`;
    fields(actor, ["id", "kind", "name", "role", "canRetractFor", "interestedIn"], path);
    if (!["person", "system"].includes(actor.kind)) report(path, 'Set kind to "person" or "system".');
    localized(actor.name, `${path}.name`);
    if (actor.role !== undefined) localized(actor.role, `${path}.role`);
    if (actor.canRetractFor !== undefined) {
      for (const other of list(actor.canRetractFor, `${path}.canRetractFor`)) {
        if (!actors.has(other)) report(path, `Use an existing actor id in canRetractFor, or remove "${other}".`);
      }
    }
    if (actor.interestedIn !== undefined) {
      for (const claimId of list(actor.interestedIn, `${path}.interestedIn`)) {
        if (!claims.has(claimId)) report(path, `Use an existing claim id in interestedIn, or remove "${claimId}".`);
      }
    }
  }

  for (const [id, claim] of claims) {
    const path = `claim ${id}`;
    fields(claim, ["id", "scope", "label", "values"], path);
    if (!nonempty(claim.scope)) report(path, "Give the claim a scope, such as a release version.");
    localized(claim.label, `${path}.label`);
    const values = entries(claim.values, `${path} value`);
    valuesByClaim.set(id, values);
    if (values.size === 0) report(path, "Define at least one possible value.");
    for (const [valueId, value] of values) {
      fields(value, ["id", "label"], `${path} value ${valueId}`);
      localized(value.label, `${path} value ${valueId}.label`);
    }
  }

  function claimValue(claimId, valueId, path, required = true) {
    if (!claims.has(claimId)) {
      report(path, `Choose an existing claimId. "${claimId}" is not defined.`);
    } else if ((required || valueId !== undefined) && !valuesByClaim.get(claimId).has(valueId)) {
      report(path, `Choose a valueId defined for claim "${claimId}". Got "${valueId}".`);
    }
  }

  function earlierEvidence(id, current, field) {
    const path = `exhibit ${current.id}`;
    const target = exhibits.get(id);
    if (!target) {
      report(path, `The ${field} reference "${id}" does not exist. Use an earlier exhibit id or remove the reference.`);
    } else if (positions.get(id) >= positions.get(current.id)) {
      report(path, `The ${field} reference "${id}" is not earlier. Move the cited exhibit before this one or choose an earlier id.`);
    } else if (!isEvidence(target)) {
      report(path, `The ${field} reference "${id}" must point to a record or statement.`);
    } else {
      return target;
    }
    return undefined;
  }

  function checkAuthority(current, target, verb) {
    const granted = actors.get(current.actorId)?.canRetractFor;
    if (current.actorId !== target.actorId && !(Array.isArray(granted) && granted.includes(target.actorId))) {
      report(`exhibit ${current.id}`,
        `"${current.actorId}" cannot ${verb} "${target.id}" from "${target.actorId}". Use the issuer, declare an authorized actor with canRetractFor, or add counterevidence.`);
    }
  }

  function checkBasis(exhibit, path) {
    const basis = exhibit.basis;
    if (!isObject(basis)) {
      report(path, "Give the statement a basis object, such as {type: \"unstated\"}.");
      return;
    }
    switch (basis.type) {
      case "observed":
        fields(basis, ["type", "sourceId"], `${path}.basis`);
        if (basis.sourceId !== undefined && !nonempty(basis.sourceId)) {
          report(path, "Use a nonempty record sourceId, or omit it for an independent observation.");
        }
        break;
      case "self":
      case "unstated":
        fields(basis, ["type"], `${path}.basis`);
        break;
      case "heard": {
        fields(basis, ["type", "from", "fromActor"], `${path}.basis`);
        const from = basis.from !== undefined;
        if (from === (basis.fromActor !== undefined)) {
          report(path, "Supply either from (an earlier exhibit id) or fromActor (a named source), one at a time.");
        } else if (from) {
          const target = earlierEvidence(basis.from, exhibit, "basis.from");
          if (target && (target.claimId !== exhibit.claimId || target.valueId !== exhibit.valueId)) {
            report(path, `The reference "${target.id}" asserts a different claim or value. Cite an earlier exhibit asserting the same claim and value.`);
          }
        } else if (!actors.has(basis.fromActor)) {
          report(path, `The fromActor "${basis.fromActor}" does not exist. Add the actor or use an unstated basis.`);
        }
        break;
      }
      default:
        report(path, "Set basis.type to observed, self, heard or unstated.");
    }
  }

  for (const exhibit of exhibits.values()) {
    const path = `exhibit ${exhibit.id}`;
    const common = ["id", "actorId", "type", "text"];
    if (!actors.has(exhibit.actorId)) report(path, `Add actor "${exhibit.actorId}" or choose an existing actorId.`);
    localized(exhibit.text, `${path}.text`);
    if (isEvidence(exhibit)) {
      const basisField = exhibit.type === "record" ? "sourceId" : "basis";
      fields(exhibit, [...common, "claimId", "valueId", "supersedes", basisField], path);
      claimValue(exhibit.claimId, exhibit.valueId, path);
      if (exhibit.type === "statement") checkBasis(exhibit, path);
      else if (!nonempty(exhibit.sourceId)) report(path, "Give the record a sourceId, such as a CI run number.");
      if (exhibit.supersedes !== undefined) {
        const target = earlierEvidence(exhibit.supersedes, exhibit, "supersedes");
        if (target) {
          if (target.claimId !== exhibit.claimId) {
            report(path, "A replacement must refer to the same claim and scope as the earlier exhibit.");
          }
          checkAuthority(exhibit, target, "supersede");
        }
      }
    } else if (exhibit.type === "retraction") {
      fields(exhibit, [...common, "retracts"], path);
      const target = earlierEvidence(exhibit.retracts, exhibit, "retracts");
      if (target) checkAuthority(exhibit, target, "retract");
    } else if (exhibit.type === "note") {
      fields(exhibit, common, path);
    } else {
      report(path, "Set type to record, statement, retraction or note.");
    }
  }

  const checkpointKeys = new Map();
  for (const [index, checkpoint] of list(data.checkpoints, "checkpoints").entries()) {
    const path = `checkpoint ${checkpoint?.after ?? index} / ${checkpoint?.claimId ?? "missing claimId"}`;
    if (!fields(checkpoint, ["after", "claimId", "status", "valueId", "evidenceIds", "rationale"], path)) continue;
    if (!exhibits.has(checkpoint.after)) report(path, "Set after to an existing exhibit id.");
    if (!Object.values(STATUS).includes(checkpoint.status)) report(path, "Choose a valid verdict status.");
    claimValue(checkpoint.claimId, checkpoint.valueId, path, checkpoint.status === STATUS.ESTABLISHED);
    if (checkpoint.valueId !== undefined && ![STATUS.ESTABLISHED, STATUS.UNVERIFIED].includes(checkpoint.status)) {
      report(path, "Supply a valueId only for an established or unverified verdict.");
    }
    const checked = checkpointKeys.get(checkpoint.after) ?? new Set();
    if (checked.has(checkpoint.claimId)) report(path, "Keep one checkpoint per claim at this exhibit.");
    checked.add(checkpoint.claimId);
    checkpointKeys.set(checkpoint.after, checked);
    for (const id of list(checkpoint.evidenceIds, `${path}.evidenceIds`)) {
      const exhibit = exhibits.get(id);
      if (!exhibit || positions.get(id) > positions.get(checkpoint.after)) {
        report(path, `Evidence "${id}" must exist by this checkpoint. Choose a visible exhibit id.`);
      } else if ((exhibit.claimId ?? exhibits.get(exhibit.retracts)?.claimId) !== checkpoint.claimId) {
        report(path, `Evidence "${id}" does not address this claim. Choose a relevant exhibit.`);
      }
    }
    localized(checkpoint.rationale, `${path}.rationale`);
  }

  if (data.decision !== undefined && fields(data.decision, ["question", "go", "hold", "scope", "requires"], "decision")) {
    for (const field of ["question", "go", "hold"]) localized(data.decision[field], `decision.${field}`);
    const requirements = list(data.decision.requires, "decision.requires");
    if (!requirements.length) report("decision.requires", "List at least one required claim and value.");
    if (data.decision.scope !== undefined && !nonempty(data.decision.scope)) {
      report("decision.scope", "Use a nonempty scope such as v2.0.0.");
    }
    for (const requirement of requirements) {
      const path = `decision requirement ${requirement?.claimId ?? "(missing claimId)"}`;
      if (!fields(requirement, ["claimId", "valueId"], path)) continue;
      claimValue(requirement.claimId, requirement.valueId, path);
      const claim = claims.get(requirement.claimId);
      if (claim && data.decision.scope !== undefined && claim.scope !== data.decision.scope) {
        report(path, `Choose a claim scoped to "${data.decision.scope}". This claim covers "${claim.scope}".`);
      }
    }
  }

  if (data.variants !== undefined) {
    for (const [id, variant] of entries(data.variants, "variant")) {
      const path = `variant ${id}`;
      fields(variant, ["id", "label", "edits", "checkpoints"], path);
      localized(variant.label, `${path}.label`);
      list(variant.edits, `${path}.edits`);
      list(variant.checkpoints, `${path}.checkpoints`);
    }
  }
  if (data.truth !== undefined && fields(data.truth, ["notes", "origins"], "truth")) {
    if (data.truth.notes !== undefined) localized(data.truth.notes, "truth.notes");
    if (data.truth.origins !== undefined) {
      if (!isObject(data.truth.origins)) report("truth.origins", "Map exhibit ids to arrays of source exhibit ids.");
      else for (const [id, origins] of Object.entries(data.truth.origins)) {
        if (!isEvidence(exhibits.get(id))) report("truth.origins", `Use an existing evidence id in place of "${id}".`);
        for (const origin of list(origins, `truth.origins.${id}`)) {
          if (!isEvidence(exhibits.get(origin))) report("truth.origins", `Use an existing evidence id in place of "${origin}".`);
        }
      }
    }
  }

  return errors;
}
