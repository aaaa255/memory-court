import { readdir, readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { load } from "../src/engine/index.js";
import { readOptions } from "./options.mjs";

const defaultDirectory = fileURLToPath(new URL("../cases/", import.meta.url));

/** The case folder named by --cases-dir, or cases/. Returns null after printing `usage` for --help. */
export function caseDirectory(args, usage) {
  const values = readOptions(args, { "cases-dir": { type: "string" } }, usage);
  if (!values) return null;
  return values["cases-dir"] === undefined ? defaultDirectory : resolve(values["cases-dir"]);
}

export async function readLibrary(directory) {
  const errors = [];
  const warnings = [];
  const cases = [];
  let index;
  try {
    index = JSON.parse(await readFile(join(directory, "index.json"), "utf8"));
  } catch (error) {
    return { cases, errors: [`Could not load cases/index.json: ${error.message}`], warnings };
  }
  if (!Array.isArray(index)) {
    return { cases, errors: ["cases/index.json: Use an array of objects with case ids."], warnings };
  }

  const folders = (await readdir(directory, { withFileTypes: true }))
    .filter(entry => entry.isDirectory()).map(entry => entry.name).sort();
  const indexed = new Set();
  for (const [position, entry] of index.entries()) {
    if (typeof entry?.id !== "string" || !/^[a-z0-9][a-z0-9_.-]*$/i.test(entry.id)
      || (entry.builtIn !== undefined && typeof entry.builtIn !== "boolean")) {
      errors.push(`cases/index.json entry ${position + 1}: Give it a case id and, optionally, a boolean builtIn flag.`);
      continue;
    }

    const { id, builtIn } = entry;
    if (indexed.has(id)) {
      errors.push(`cases/index.json: "${id}" is listed twice. Keep one entry.`);
      continue;
    }
    indexed.add(id);
    if (!folders.includes(id)) {
      errors.push(`${id}: No matching case folder. Add "${id}/case.json" or remove the index entry.`);
      continue;
    }

    let json;
    try {
      json = await readFile(join(directory, id, "case.json"), "utf8");
    } catch (error) {
      errors.push(`${id}: Could not read case.json. Add a readable case file. (${error.code ?? error.message})`);
      continue;
    }

    const { case: caseData, errors: caseErrors, warnings: caseWarnings } = load(json);
    errors.push(...caseErrors.map(message => `${id}/case.json: ${message}`));
    if (builtIn) errors.push(...caseWarnings);
    else warnings.push(...caseWarnings);
    if (!caseData) continue;
    if (caseData.id !== id) {
      errors.push(`${id}/case.json: Change its id from "${caseData.id}" to "${id}", or rename the folder and index entry to match.`);
      continue;
    }
    cases.push(caseData);
  }
  for (const folder of folders) {
    if (!indexed.has(folder)) errors.push(`${folder}: Add this case folder to cases/index.json.`);
  }

  return { cases, errors, warnings };
}
