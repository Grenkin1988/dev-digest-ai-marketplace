#!/usr/bin/env node
// Release tooling for the dev-digest marketplace. See docs/RELEASES.md.
//
//   node scripts/release.mjs bump <plugin> <patch|minor|major|X.Y.Z>
//   node scripts/release.mjs tag <plugin>|--all [--push]
//   node scripts/release.mjs rollback <plugin> <X.Y.Z>
//   node scripts/release.mjs check-bump <base-ref>
//
// Claude Code only delivers an update when the `version` string in plugin.json changes, and
// moving to an older version is not a reliable way to reach users. So a rollback is a roll-forward:
// restore the old files and publish them under a new, higher version.
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { posix } from "node:path";

const join = posix.join; // forward slashes: paths are also used in "git show <ref>:<path>"

const MARKETPLACE = ".claude-plugin/marketplace.json";

const fail = (msg) => {
  console.error(`error: ${msg}`);
  process.exit(1);
};

const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();
const gitOk = (...args) => {
  try {
    git(...args);
    return true;
  } catch {
    return false;
  }
};

// ---------- semver ----------
const parse = (v) => {
  const m = /^(\d+)\.(\d+)\.(\d+)$/.exec(v ?? "");
  return m ? m.slice(1).map(Number) : null;
};
const compare = (a, b) => {
  const [x, y] = [parse(a), parse(b)];
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] - y[i];
  return 0;
};
const next = (current, level) => {
  const [maj, min, pat] = parse(current);
  if (level === "major") return `${maj + 1}.0.0`;
  if (level === "minor") return `${maj}.${min + 1}.0`;
  if (level === "patch") return `${maj}.${min}.${pat + 1}`;
  return level; // explicit X.Y.Z
};

// ---------- marketplace / plugins ----------
const readJson = (path) => JSON.parse(readFileSync(path, "utf8"));
const writeJson = (path, data) => writeFileSync(path, JSON.stringify(data, null, 2) + "\n");

const localPlugins = () =>
  (readJson(MARKETPLACE).plugins ?? [])
    .filter((e) => typeof e.source === "string" && e.source.startsWith("./"))
    .map((e) => ({ name: e.name, dir: e.source.replace(/^\.\//, "").replace(/\/$/, "") }));

const plugin = (name) => {
  const p = localPlugins().find((x) => x.name === name);
  if (!p) fail(`plugin "${name}" is not a local plugin in ${MARKETPLACE}`);
  p.manifest = join(p.dir, ".claude-plugin", "plugin.json");
  if (!existsSync(p.manifest)) fail(`${p.manifest} does not exist`);
  return p;
};

const versionOf = (p) => {
  const v = readJson(p.manifest).version;
  if (!parse(v)) fail(`${p.manifest}: version "${v}" is not X.Y.Z`);
  return v;
};

const setVersion = (p, version) => {
  const manifest = readJson(p.manifest);
  manifest.version = version;
  writeJson(p.manifest, manifest);
};

// Claude Code resolves dependency ranges only through "<plugin>--v<version>" tags.
const tagName = (name, version) => `${name}--v${version}`;
const legacyTagName = (name, version) => `${name}-v${version}`; // releases before 2026-12-22
const tagExists = (t) => gitOk("rev-parse", "--verify", "--quiet", `refs/tags/${t}`);

// ---------- changelog ----------
const changelogPath = (p) => join(p.dir, "CHANGELOG.md");
const readChangelog = (p) => (existsSync(changelogPath(p)) ? readFileSync(changelogPath(p), "utf8").replace(/\r\n/g, "\n") : "");
const hasSection = (text, version) =>
  text.split("\n").some((l) => new RegExp(`^## ${version.replace(/\./g, "\\.")} - \\d{4}-\\d{2}-\\d{2}\\s*$`).test(l));

const requireCleanTree = () => {
  if (git("status", "--porcelain")) fail("working tree has uncommitted changes; commit or stash them first");
};

// ---------- commands ----------
function bump(name, level) {
  if (!name || !level) fail("usage: bump <plugin> <patch|minor|major|X.Y.Z>");
  const p = plugin(name);
  const current = versionOf(p);
  if (!["patch", "minor", "major"].includes(level) && !parse(level))
    fail(`"${level}" is not patch, minor, major or X.Y.Z`);
  const target = next(current, level);
  if (compare(target, current) <= 0) fail(`new version ${target} must be higher than ${current}`);
  setVersion(p, target);
  console.log(`${name}: ${current} -> ${target}`);
  console.log(`Add a "## ${target} - YYYY-MM-DD" section to ${changelogPath(p)}.`);
  console.log(`Next: commit "${p.manifest}" with your change and open a PR. The tag ${tagName(name, target)} is created after merge.`);
}

function tag(target, ...flags) {
  if (!target) fail("usage: tag <plugin>|--all [--push]");
  requireCleanTree();
  const branch = git("rev-parse", "--abbrev-ref", "HEAD");
  if (branch !== "main" && branch !== "HEAD") console.warn(`warning: tagging on branch "${branch}", releases are normally tagged on main`);

  const names = target === "--all" ? localPlugins().map((p) => p.name) : [target];
  const created = [];
  for (const name of names) {
    const p = plugin(name);
    const version = versionOf(p);
    const t = tagName(name, version);
    if (tagExists(t)) {
      console.log(`${t}: already exists, skipped`);
      continue;
    }
    git("tag", "-a", t, "-m", `${name} v${version}`);
    created.push(t);
    console.log(`${t}: created at ${git("rev-parse", "--short", "HEAD")}`);
  }

  if (flags.includes("--push") && created.length) {
    git("push", "origin", ...created.map((t) => `refs/tags/${t}`));
    console.log(`pushed: ${created.join(", ")}`);
  } else if (created.length) {
    console.log(`Push with: git push origin ${created.join(" ")}`);
  }
}

function rollback(name, version) {
  if (!name || !version) fail("usage: rollback <plugin> <X.Y.Z>");
  if (!parse(version)) fail(`"${version}" is not X.Y.Z`);
  requireCleanTree();
  const p = plugin(name);
  const t = [tagName(name, version), legacyTagName(name, version)].find(tagExists);
  if (!t) fail(`tag ${tagName(name, version)} not found (run "git fetch --tags" or check "git tag -l '${name}-*'")`);

  const current = versionOf(p);
  if (compare(version, current) >= 0) fail(`${version} is not older than the current version ${current}`);
  const target = next(current, "patch");

  const changelog = readChangelog(p); // keep the history of the version being rolled back

  // Replace the plugin folder with its content at the tag (also removes files added since then).
  git("rm", "-r", "-q", "--", p.dir);
  git("checkout", t, "--", p.dir);
  setVersion(p, target);
  git("add", "--", p.manifest);
  if (changelog) {
    const section = `## ${target} - ${new Date().toISOString().slice(0, 10)}\n\n- Rolled back to ${version}.\n\n`;
    const at = changelog.search(/^## /m);
    writeFileSync(changelogPath(p), at === -1 ? `${changelog.trimEnd()}\n\n${section}` : changelog.slice(0, at) + section + changelog.slice(at));
    git("add", "--", changelogPath(p));
  }

  // The catalog entry is not restored automatically: point out differences.
  const entryNow = JSON.stringify(readJson(MARKETPLACE).plugins.find((e) => e.name === name));
  let entryThen;
  try {
    entryThen = JSON.stringify(JSON.parse(git("show", `${t}:${MARKETPLACE}`)).plugins.find((e) => e.name === name));
  } catch {
    entryThen = undefined;
  }
  if (entryThen !== entryNow)
    console.warn(`warning: the "${name}" entry in ${MARKETPLACE} differs from ${t}; review it by hand`);

  console.log(`${name}: files restored from ${t}, version set to ${target} (current is ${current}, so users receive it).`);
  console.log("Changes are staged. Review with: git diff --cached");
  console.log(`Then commit, e.g. "fix(${name}): roll back to v${version}", and open a PR.`);
}

function checkBump(base) {
  if (!base) fail("usage: check-bump <base-ref>");
  const changed = git("diff", "--name-only", `${base}...HEAD`).split("\n").filter(Boolean);
  const problems = [];
  for (const { name, dir } of localPlugins()) {
    if (!changed.some((f) => f.startsWith(dir + "/"))) continue;
    const p = plugin(name);
    const now = versionOf(p);
    if (!hasSection(readChangelog(p), now))
      problems.push(`${name}: ${changelogPath(p)} has no "## ${now} - YYYY-MM-DD" section`);
    let before;
    try {
      before = JSON.parse(git("show", `${base}:${p.manifest}`)).version;
    } catch {
      console.log(`${name}: new plugin at ${now}`);
      continue;
    }
    if (!parse(before)) {
      console.log(`${name}: ${before ?? "no version"} -> ${now}`);
    } else if (compare(now, before) <= 0) {
      problems.push(`${name}: files changed but version ${now} is not higher than ${before} on ${base} (run: node scripts/release.mjs bump ${name} patch)`);
    } else {
      console.log(`${name}: ${before} -> ${now}`);
    }
  }
  if (problems.length) {
    problems.forEach((m) => console.error(`error: ${m}`));
    process.exit(1);
  }
  console.log("version bump check passed");
}

const [cmd, ...args] = process.argv.slice(2);
const commands = { bump, tag, rollback, "check-bump": checkBump };
if (!commands[cmd]) {
  console.error("usage: node scripts/release.mjs <bump|tag|rollback|check-bump> ...  (see docs/RELEASES.md)");
  process.exit(1);
}
commands[cmd](...args);
