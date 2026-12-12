import { caseDirectory, readLibrary } from "./cases.mjs";

const usage = `Usage: node scripts/validate.mjs [--cases-dir <dir>]

Checks each case listed in <dir>/index.json, and its variants. <dir> is cases/
unless you name another folder. Each error names the case, the exhibit and a fix.`;

async function validate() {
  const directory = caseDirectory(process.argv.slice(2), usage);
  if (!directory) return;
  const { cases, errors, warnings } = await readLibrary(directory);
  for (const warning of warnings) console.warn(`Warning: ${warning}`);
  for (const error of errors) console.error(`Error: ${error}`);
  if (errors.length) {
    console.error(`Validation failed with ${errors.length} error(s).`);
    process.exitCode = 1;
  } else {
    const variants = cases.reduce((total, item) => total + (item.variants?.length ?? 0), 0);
    console.log(`Validated ${cases.length} case(s) and ${variants} variant(s). ${warnings.length} warning(s).`);
  }
}

try {
  await validate();
} catch (error) {
  console.error(`Validation failed: ${error.message}`);
  process.exitCode = 1;
}
