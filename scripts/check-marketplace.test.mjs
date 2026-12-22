// Tests of the plugin checks: node --test scripts/*.test.mjs
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const CHECK = fileURLToPath(new URL("./check-marketplace.mjs", import.meta.url));

/** Runs the check on a marketplace with plugins "app" and "lib"; `skill` is the text of app's skill. */
function check(skill, dependencies = [], extra = {}) {
  const root = mkdtempSync(join(tmpdir(), "check-test-"));
  const files = {
    ".claude-plugin/marketplace.json": JSON.stringify({ name: "m", plugins: ["app", "lib"].map((name) => ({ name, source: `./plugins/${name}` })) }),
    "plugins/app/.claude-plugin/plugin.json": JSON.stringify({ name: "app", version: "1.0.0", dependencies }),
    "plugins/lib/.claude-plugin/plugin.json": JSON.stringify({ name: "lib", version: "1.0.0" }),
    "plugins/app/skills/one/SKILL.md": `---\nname: one\n---\n${skill}\n`,
    "plugins/lib/skills/two/SKILL.md": "---\nname: two\n---\nText\n",
    ...extra,
  };
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  }
  const { status, stdout } = spawnSync(process.execPath, [CHECK, root], { encoding: "utf8" });
  rmSync(root, { recursive: true, force: true });
  return { status, stdout };
}
const LIB = [{ name: "lib", version: "^1.0.0" }];

test("a reference to another plugin needs a dependency", () => {
  assert.match(check("Load `lib:two`.").stdout, /no dependency on "lib"/);
  assert.equal(check("Load `lib:two`, then `app:one`. Uses node:test.", LIB).status, 0);
});

test("a reference must point to an existing component", () => {
  assert.match(check("Load `lib:three`.", LIB).stdout, /"lib:three" does not exist/);
});

test("project names and home folders are rejected, except in third-party notices", () => {
  for (const text of ["from @devdigest/shared", "see DevDigest", "run /sdd-run-lite", "C:\\Users\\sam\\x", "in /home/sam/x"])
    assert.match(check(text).stdout, /project-specific reference/, text);
  const allowed = check("Install app@dev-digest, see ~/.claude and /users/:id.", [], { "plugins/app/THIRD_PARTY_NOTICES.md": "DevDigest" });
  assert.equal(allowed.status, 0, allowed.stdout);
});
