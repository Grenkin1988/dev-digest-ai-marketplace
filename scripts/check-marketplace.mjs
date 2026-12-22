#!/usr/bin/env node
// Checks that `claude plugin validate` does not cover:
//  - every relative-path plugin source exists on disk;
//  - the entry name matches plugin.json `name` (otherwise installs fail with "not found");
//  - `version` is set in plugin.json only, never in both places;
//  - declared dependencies exist in this marketplace and their current version is in range;
//  - agents and skills refer to another plugin's component only if it exists and that plugin is a dependency;
//  - plugin files name no project they came from and no personal home folder;
//  - copies of the read-only Bash guard are identical (plugins cannot share files);
//  - no plugin uses Git LFS pointers or files outside its own directory (symlinks out);
//  - all descriptions (catalog, plugin.json, skill/agent frontmatter) and all repository text are in English.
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

// Descriptions must be in English: reject any letter outside the Latin script.
// A Greek letter on its own (a math symbol) and the info sign are not text in another language.
const NON_LATIN_LETTER = /(?!(?<!\p{L})(?:\p{Script=Greek}|\u2139)(?!\p{L}))[^\P{L}\p{Script=Latin}]/u;
const checkEnglish = (where, text) => {
  if (typeof text === "string" && NON_LATIN_LETTER.test(text))
    errors.push(`${where}: description must be in English`);
};
checkEnglish("marketplace.json", marketplace.description ?? marketplace.metadata?.description);

const TEXT_FILE = /\.(md|json|ya?ml|mjs|js|cjs|tsx?|py|sh|txt)$|^(CODEOWNERS|\.gitattributes|\.gitignore)$/;
const seen = new Set();
const manifests = new Map();
const guards = [];
const scopedRefs = [];
const components = new Set();
// Names of the project the plugins were extracted from. "dev-digest" is this marketplace, so it is allowed.
const PROJECT_NAME = /devdigest|reviewer-core|sdd-run/i;
const HOME_FOLDER = /(?<![\w.~/-])(?:[A-Za-z]:[\\/]+Users[\\/]+|\/(?:home|Users)\/)\w/; // not "/users/…", a common API route
for (const entry of marketplace.plugins ?? []) {
  const label = `plugin "${entry.name}"`;
  if (seen.has(entry.name)) errors.push(`${label}: duplicate name`);
  seen.add(entry.name);
  checkEnglish(`${label} (marketplace.json entry)`, entry.description);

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
      manifests.set(entry.name, manifest);
      checkEnglish(`${label} (plugin.json)`, manifest.description);
      if (manifest.name !== entry.name)
        errors.push(`${label}: plugin.json name "${manifest.name}" differs from marketplace entry name`);
      if (manifest.version && entry.version)
        errors.push(`${label}: version is set in both plugin.json and marketplace.json; keep it in plugin.json only`);
      if (!manifest.version)
        warnings.push(`${label}: no version in plugin.json; users will receive every commit as an update`);
    }
  }

  const guard = join(dir, "hooks", "readonly-bash.mjs");
  if (existsSync(guard)) guards.push({ path: relative(root, guard).split(sep).join("/"), text: readFileSync(guard, "utf8") });

  walk(dir, dir, label, entry.name);
}

for (const g of guards.slice(1))
  if (g.text !== guards[0].text) errors.push(`${g.path} differs from ${guards[0].path}; keep the copies identical`);

for (const [name, manifest] of manifests)
  for (const dep of manifest.dependencies ?? []) {
    const { name: depName, version: range, marketplace: other } = typeof dep === "string" ? { name: dep } : dep;
    if (other || depName.includes("@")) continue; // from another marketplace
    if (!seen.has(depName)) errors.push(`plugin "${name}": dependency "${depName}" is not in this marketplace`);
    else if (range && manifests.has(depName) && inCaretRange(manifests.get(depName).version, range) === false)
      errors.push(`plugin "${name}": dependency "${depName}" is ${manifests.get(depName).version}, outside ${range}`);
  }

for (const { from, where, plugin, component } of scopedRefs) {
  if (!seen.has(plugin)) continue; // not a plugin of this marketplace, e.g. "node:test"
  if (!components.has(`${plugin}:${component}`)) errors.push(`${where}: "${plugin}:${component}" does not exist`);
  const deps = (manifests.get(from)?.dependencies ?? []).map((d) => (typeof d === "string" ? d : d.name));
  if (plugin !== from && !deps.includes(plugin))
    errors.push(`${where}: uses "${plugin}:${component}", but plugin "${from}" has no dependency on "${plugin}"`);
}

// Only "^X.Y.Z" is checked; other range forms return undefined (Claude Code checks them at load time).
function inCaretRange(version, range) {
  const r = /^\^(\d+)\.(\d+)\.(\d+)$/.exec(range);
  const v = /^(\d+)\.(\d+)\.(\d+)$/.exec(version ?? "");
  if (!r || !v) return undefined;
  const [a, b] = [v.slice(1).map(Number), r.slice(1).map(Number)];
  const fixed = b.findIndex((n) => n > 0); // the leftmost non-zero part must not change
  const same = a.slice(0, fixed + 1).every((n, i) => n === b[i]);
  const cmp = a.map((n, i) => n - b[i]).find((d) => d !== 0) ?? 0;
  return same && cmp >= 0;
}

function walk(pluginDir, current, label, plugin) {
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
      walk(pluginDir, p, label, plugin);
      continue;
    }
    const rel = relative(pluginDir, p).split(sep).join("/");
    if (/^(skills\/[^/]+\/SKILL\.md|agents\/[^/]+\.md)$/.test(rel)) {
      // Check the frontmatter (name, description) of skills and agents.
      const frontmatter = readFileSync(p, "utf8").match(/^---\r?\n([\s\S]*?)\r?\n---/);
      if (!frontmatter) errors.push(`${label}: ${rel} has no frontmatter`);
      else checkEnglish(`${label} (${rel} frontmatter)`, frontmatter[1]);
    }
    const component = /^(?:skills\/([^/]+)\/SKILL\.md|agents\/([^/]+)\.md)$/.exec(rel);
    if (component) components.add(`${plugin}:${component[1] ?? component[2]}`);
    if (TEXT_FILE.test(name) && name !== "THIRD_PARTY_NOTICES.md")
      readFileSync(p, "utf8").split("\n").forEach((line, i) => {
        const where = `${relative(root, p).split(sep).join("/")}:${i + 1}`;
        const found = PROJECT_NAME.exec(line) ?? HOME_FOLDER.exec(line);
        if (found) errors.push(`${where}: project-specific reference "${found[0]}"; plugins must work in any project`);
        if (/^(agents|skills)\//.test(rel))
          for (const m of line.matchAll(/(?<![\w:/-])([a-z][a-z0-9-]*):([a-z][a-z0-9-]*)(?![\w:])/g))
            scopedRefs.push({ from: plugin, where, plugin: m[1], component: m[2] });
      });
    if (st.size < 200) {
      const head = readFileSync(p, "utf8");
      if (head.startsWith("version https://git-lfs.github.com/spec/"))
        errors.push(`${label}: ${relative(root, p)} is a Git LFS pointer; plugin files must not use LFS`);
    }
  }
}

// All repository text must be in English: scan every text file for non-Latin letters.
const SKIP_DIR = new Set([".git", "node_modules", "dist"]); // dist: minified build output
(function scanText(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    const st = lstatSync(p);
    if (st.isDirectory()) {
      if (!SKIP_DIR.has(name)) scanText(p);
      continue;
    }
    if (!st.isFile() || !TEXT_FILE.test(name)) continue;
    readFileSync(p, "utf8").split("\n").forEach((line, i) => {
      if (NON_LATIN_LETTER.test(line))
        errors.push(`${relative(root, p).split(sep).join("/")}:${i + 1}: text must be in English`);
    });
  }
})(root);

finish();

function finish() {
  for (const w of warnings) console.log(`warning: ${w}`);
  for (const e of errors) console.log(`error: ${e}`);
  if (errors.length) process.exit(1);
  console.log(`marketplace checks passed (${seen.size} plugin(s))`);
  process.exit(0);
}
