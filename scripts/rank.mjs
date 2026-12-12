import { ERROR_LABEL, rank } from "../src/engine/index.js";
import { caseDirectory, readLibrary } from "./cases.mjs";

const usage = `Usage: node scripts/rank.mjs [--cases-dir <dir>]

Scores every registered judge on each case listed in <dir>/index.json and its
variants, and counts each kind of mistake. <dir> is cases/ unless you name
another folder.`;

async function printRanking() {
  const directory = caseDirectory(process.argv.slice(2), usage);
  if (!directory) return;
  const { cases, errors, warnings } = await readLibrary(directory);
  for (const warning of warnings) console.warn(`Warning: ${warning}`);
  if (errors.length) throw new Error(errors.join("\n"));

  const result = rank(cases);
  const columns = Object.entries({
    echo: ERROR_LABEL.ECHO,
    rumor: ERROR_LABEL.RUMOR,
    self: ERROR_LABEL.SELF,
    retract: ERROR_LABEL.RETRACTION,
    conflict: ERROR_LABEL.CONFLICT,
    stale: ERROR_LABEL.STALE,
    skeptical: ERROR_LABEL.SKEPTICAL,
    other: ERROR_LABEL.OTHER,
  });
  const table = [
    ["Judge", "Correct", ...columns.map(([column]) => column)],
    ...result.rows.map(row => [row.judgeId, `${row.correct}/${row.total}`, ...columns.map(([, label]) => String(row.errors[label]))]),
  ];
  const widths = table[0].map((_, index) => Math.max(...table.map(row => row[index].length)));
  console.log(`Memory Court | ${result.scenarios} scenarios | ${result.locale}`);
  for (const row of table) {
    console.log(row.map((cell, index) => index === 0 ? cell.padEnd(widths[index]) : cell.padStart(widths[index])).join("  "));
  }
  console.log("Error counts can overlap at a checkpoint.");
  console.log(columns.map(([column, label]) => `${column}=${label}`).join(", "));
}

try {
  await printRanking();
} catch (error) {
  console.error(`Could not rank cases: ${error.message}`);
  process.exitCode = 1;
}
