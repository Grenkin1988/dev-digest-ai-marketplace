#!/usr/bin/env node
// Checks that `claude plugin validate` does not cover:
//  - every relative-path plugin source exists on disk;
//  - the entry name matches plugin.json `name` (otherwise installs fail with "not found");
//  - `version` is set in plugin.json only, never in both places;
//  - no plugin uses Git LFS pointers or files outside its own directory (symlinks out).
import { readFileSync, existsSync, statSync, readdirSync, lstatSync, realpathSync } from "node:fs";
import { join, resolve, relative, sep } from "node:path";

const root = resolve(process.argv[2] ?? ".");
const errors = [];
const warnings = [];

const readJson = (p) => {
  try {
    return JSON.parse(readFileSync(p, "utf8"));
  } catch (e) {
    errors.push(`${relative(root, p)}: invalid JSON (${e.message})`);
    return null;
  }
};

const marketplace = readJson(join(root, ".claude-plugin", "marketplace.json"));
if (!marketplace) finish();

const seen = new Set();
for (const entry of marketplace.plugins ?? []) {
  const label = `plugin "${entry.name}"`;
  if (seen.has(entry.name)) errors.push(`${label}: duplicate name`);
  seen.add(entry.name);

  if (typeof entry.source !== "string") continue; // remote sources are validated in their own repos
  if (!entry.source.startsWith("./")) {
    errors.push(`${label}: relative source must start with "./"`);
    continue;
  }
  const dir = resolve(root, entry.source);
  if (!existsSync(dir) || !statSync(dir).isDirectory()) {
    errors.push(`${label}: source directory ${entry.source} does not exist`);
    continue;
  }

  const manifestPath = join(dir, ".claude-plugin", "plugin.json");
  if (existsSync(manifestPath)) {
    const manifest = readJson(manifestPath);
    if (manifest) {
      if (manifest.name !== entry.name)
        errors.push(`${label}: plugin.json name "${manifest.name}" differs from marketplace entry name`);
      if (manifest.version && entry.version)
        errors.push(`${label}: version is set in both plugin.json and marketplace.json; keep it in plugin.json only`);
      if (!manifest.version)
        warnings.push(`${label}: no version in plugin.json; users will receive every commit as an update`);
    }
  }

  walk(dir, dir, label);
}

function walk(pluginDir, current, label) {
  for (const name of readdirSync(current)) {
    const p = join(current, name);
    const st = lstatSync(p);
    if (st.isSymbolicLink()) {
      const target = realpathSync(p);
      if (!(target + sep).startsWith(pluginDir + sep))
        errors.push(`${label}: symlink ${relative(root, p)} points outside the plugin directory`);
      continue;
    }
    if (st.isDirectory()) {
      walk(pluginDir, p, label);
    } else if (st.size < 200) {
      const head = readFileSync(p, "utf8");
      if (head.startsWith("version https://git-lfs.github.com/spec/"))
        errors.push(`${label}: ${relative(root, p)} is a Git LFS pointer; plugin files must not use LFS`);
    }
  }
}

finish();

function finish() {
  for (const w of warnings) console.log(`warning: ${w}`);
  for (const e of errors) console.log(`error: ${e}`);
  if (errors.length) process.exit(1);
  console.log(`marketplace checks passed (${seen.size} plugin(s))`);
  process.exit(0);
}
