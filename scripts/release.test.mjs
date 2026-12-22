// Tests of scripts/release.mjs in a throwaway repository: node --test scripts/*.test.mjs
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";

const RELEASE = fileURLToPath(new URL("./release.mjs", import.meta.url));
let dir;
const git = (...args) => execFileSync("git", args, { cwd: dir, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
const release = (...args) => spawnSync(process.execPath, [RELEASE, ...args], { cwd: dir, encoding: "utf8" });
const write = (path, text) => writeFileSync(join(dir, path), text);
const commit = (message) => (git("add", "-A"), git("commit", "-qm", message));
const manifest = (version) => write("plugins/p/.claude-plugin/plugin.json", JSON.stringify({ name: "p", version }));

before(() => {
  dir = mkdtempSync(join(tmpdir(), "release-test-"));
  git("init", "-q", "-b", "main");
  for (const [k, v] of [["user.email", "t@example.com"], ["user.name", "t"], ["core.autocrlf", "false"]]) git("config", k, v);
  mkdirSync(join(dir, ".claude-plugin"));
  mkdirSync(join(dir, "plugins/p/.claude-plugin"), { recursive: true });
  write(".claude-plugin/marketplace.json", JSON.stringify({ name: "m", plugins: [{ name: "p", source: "./plugins/p" }] }));
  manifest("1.0.0");
  write("plugins/p/CHANGELOG.md", "# Changelog\n\n## 1.0.0 - 2026-01-01\n\n- First.\n");
  commit("one");
});
after(() => rmSync(dir, { recursive: true, force: true }));

test("tag uses the double-dash form and is safe to re-run", () => {
  assert.equal(release("tag", "--all").status, 0);
  assert.equal(git("tag"), "p--v1.0.0");
  assert.match(release("tag", "--all").stdout, /already exists/);
});

test("check-bump requires a higher version and its changelog section", () => {
  git("switch", "-qc", "change");
  write("plugins/p/a.txt", "a");
  commit("no bump");
  assert.match(release("check-bump", "main").stderr, /not higher than 1\.0\.0/);
  manifest("1.1.0");
  commit("bump");
  assert.match(release("check-bump", "main").stderr, /no "## 1\.1\.0 - YYYY-MM-DD" section/);
  write("plugins/p/CHANGELOG.md", "# Changelog\n\n## 1.1.0 - 2026-02-01\n\n- Second.\n\n## 1.0.0 - 2026-01-01\n\n- First.\n");
  commit("changelog");
  assert.equal(release("check-bump", "main").status, 0);
});

test("rollback restores the files, bumps the version and keeps the changelog history", () => {
  assert.equal(release("rollback", "p", "1.0.0").status, 0);
  assert.equal(JSON.parse(readFileSync(join(dir, "plugins/p/.claude-plugin/plugin.json"), "utf8")).version, "1.1.1");
  const log = readFileSync(join(dir, "plugins/p/CHANGELOG.md"), "utf8");
  assert.deepEqual(log.match(/^## \S+/gm), ["## 1.1.1", "## 1.1.0", "## 1.0.0"]);
  commit("rollback");
  assert.equal(release("check-bump", "main").status, 0);
});

test("rollback still finds releases tagged in the old single-dash form", () => {
  git("tag", "p-v1.0.0", "p--v1.0.0^{}");
  git("tag", "-d", "p--v1.0.0");
  assert.equal(release("rollback", "p", "1.0.0").status, 0);
});
