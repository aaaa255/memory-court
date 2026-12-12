import { parseArgs } from "node:util";

/**
 * Reads a script's command-line options, plus --help. For --help it prints `usage` and returns null; an unknown
 * option fails with a pointer to --help.
 */
export function readOptions(args, options, usage) {
  let values;
  try {
    ({ values } = parseArgs({ args, options: { ...options, help: { type: "boolean", short: "h" } } }));
  } catch (error) {
    // Some Node versions add advice about positional arguments, which these scripts do not take.
    const message = error.message.replace(/\.? To specify a positional argument[\s\S]*$/, "").replace(/\.?$/, ".");
    throw new Error(`${message} Run with --help to see the options.`);
  }
  if (!values.help) return values;
  console.log(usage);
  return null;
}
