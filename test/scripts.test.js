import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));

function invoke(script, ...args) {
  return spawnSync(process.execPath, [`scripts/${script}.mjs`, ...args], { cwd: root, encoding: "utf8" });
}

test("validate exits successfully for the shipped library", () => {
  const result = invoke("validate");
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /Validated \d+ case\(s\) and \d+ variant\(s\)\. \d+ warning\(s\)\./);
});

test("validate names the bad case, exhibit and repair, and checks index entries both ways", () => {
  const result = invoke("validate", "--cases-dir", "test/fixtures/bad-cases");
  assert.equal(result.status, 1);
  assert.match(result.stderr, /bad-hearsay \/ exhibit e1:.*"missing" does not exist.*Use an earlier exhibit id/);
  assert.match(result.stderr, /missing-case: No matching case folder/);
  assert.match(result.stderr, /unlisted-case: Add this case folder to cases\/index\.json/);
});

test("rank prints each judge, denominator and error column", () => {
  const result = invoke("rank");
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /Correct\s+echo\s+rumor\s+self\s+retract\s+conflict\s+stale\s+skeptical\s+other/);
  assert.match(result.stdout, /provenance\s+\d+\/\d+/);
  assert.match(result.stdout, /headcount\s+\d+\/\d+/);
});

test("each command explains its options with --help and points to it after a typo", () => {
  for (const [script, option] of [["validate", "--cases-dir"], ["rank", "--cases-dir"], ["serve", "--port"], ["map-agent-web", "--directory"]]) {
    const help = invoke(script, "--help");
    assert.equal(help.status, 0, help.stderr);
    assert.match(help.stdout, new RegExp(`^Usage: node scripts/${script}\\.mjs \\[${option} <`));
    const typo = invoke(script, "--nope");
    assert.equal(typo.status, 1);
    assert.match(typo.stderr, /Unknown option '--nope'\. Run with --help to see the options\./);
  }
  // The whole option is quoted back, even when it contains a full stop.
  assert.match(invoke("validate", "--bogus. option").stderr, /Unknown option '--bogus\. option'\. Run with --help/);
});

test("serve gives a readable error for an invalid port", () => {
  const result = invoke("serve", "--port", "outside");
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Use --port with a number/);
});

test("the failure zoo's error drawings match the interface", () => {
  const result = invoke("draw-pictograms", "--check");
  assert.equal(result.status, 0, result.stderr);
});

test("refreshing the agent web map keeps the old map when most network files do not answer", async () => {
  const folder = await mkdtemp(join(tmpdir(), "memory-court-map-"));
  try {
    const [directory, out] = [join(folder, "directory.md"), join(folder, "map.json")];
    // Nothing answers at port 9, so neither file can be read.
    await writeFile(directory, ["one", "two"].map(name => `|http://127.0.0.1:9/${name}/|${name}|-|-|[Link](http://127.0.0.1:9/${name}/net.network.json)|`).join("\n"));
    await writeFile(out, "the good map");
    const result = invoke("map-agent-web", "--directory", directory, "--out", out);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /Only 0 of 2 network files could be read, so nothing was written/);
    assert.equal(await readFile(out, "utf8"), "the good map");
  } finally {
    await rm(folder, { recursive: true });
  }
});
