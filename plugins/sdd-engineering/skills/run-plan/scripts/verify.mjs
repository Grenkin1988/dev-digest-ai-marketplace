#!/usr/bin/env node
// One command for lint + typecheck + tests, with a SHORT summary. No dependencies.
//
//   node verify.mjs                 quick: only packages changed against the base (+ uncommitted)
//   node verify.mjs --full          every package, plus the checks marked "fullOnly"
//   node verify.mjs --full --e2e    ...plus the e2e command of the project profile
//   node verify.mjs web api         just these packages
//   node verify.mjs --base <ref>    quick mode against another base
//   node verify.mjs --dry-run       print what would run, run nothing
//   node verify.mjs --bootstrap     install missing dependencies of every package, check nothing
//
// Packages and commands come from the ```json block under "## Verify" in .claude/sdd-profile.md.
// Without it, every package.json in the repository is a package, checked with its own lint,
// typecheck and test scripts.
//
// Why: agents that run whole suites pull the full log into their context, and every later turn
// re-sends it. This keeps the logs in .verify/ and prints pass/fail per check. The reviewer reads
// .verify/summary.md.
//
// Exit code: 0 every check passed, 1 a check failed, 2 bad usage, bad profile or missing deps.
import { execFileSync, spawnSync } from "node:child_process";
import { closeSync, existsSync, lstatSync, mkdirSync, openSync, readFileSync, readdirSync, rmSync, unlinkSync, writeFileSync } from "node:fs";
import { connect } from "node:net";
import { join, posix } from "node:path";

const stop = (message) => {
  console.error(`verify: ${message}`);
  process.exit(2);
};
const git = (...args) => execFileSync("git", args, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], maxBuffer: 1 << 28 }).trim();
const tryGit = (...args) => {
  try {
    return git(...args);
  } catch {
    return "";
  }
};
const lines = (text) => text.split(/\r?\n/).filter(Boolean);

// ---------- arguments ----------
const opts = { full: false, e2e: false, dry: false, bootstrap: false, base: "", names: [] };
for (let argv = process.argv.slice(2); argv.length; ) {
  const a = argv.shift();
  if (a === "--full") opts.full = true;
  else if (a === "--e2e") opts.e2e = true;
  else if (a === "--dry-run") opts.dry = true;
  else if (a === "--bootstrap") opts.bootstrap = true;
  else if (a === "--base") opts.base = argv.shift() ?? stop("--base needs a ref");
  else if (a.startsWith("-")) stop(`unknown option ${a}`);
  else opts.names.push(a);
}

const ROOT = tryGit("rev-parse", "--show-toplevel") || stop("not inside a git repository");
process.chdir(ROOT);
const OUT = ".verify";

// ---------- packages ----------
const LOCKS = {
  "pnpm-lock.yaml": ["pnpm run", "pnpm install --frozen-lockfile"],
  "yarn.lock": ["yarn run", existsSync(".yarnrc.yml") ? "yarn install --immutable" : "yarn install --frozen-lockfile"],
  "bun.lock": ["bun run", "bun install --frozen-lockfile"],
  "bun.lockb": ["bun run", "bun install --frozen-lockfile"],
  "package-lock.json": ["npm run", "npm ci"],
};
const manifestOf = (dir) => {
  const path = join(dir, "package.json");
  if (!existsSync(path)) return null;
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch (e) {
    return stop(`${posix.join(dir, "package.json")}: invalid JSON (${e.message})`);
  }
};
/** The nearest folder, from `dir` up to the root, that has a lockfile. */
function lockOf(dir) {
  for (let d = dir; ; d = posix.dirname(d)) {
    const lock = Object.keys(LOCKS).find((f) => existsSync(join(d, f)));
    if (lock) return { dir: d, run: LOCKS[lock][0], install: LOCKS[lock][1] };
    if (d === ".") return null;
  }
}

function fromProfile() {
  const file = ".claude/sdd-profile.md";
  if (!existsSync(file)) return null;
  const section = readFileSync(file, "utf8").replace(/\r\n/g, "\n").split(/^## /m).find((s) => /^Verify\b/.test(s));
  const block = section && /```json\n([\s\S]*?)```/.exec(section);
  if (!block) return null;
  let config;
  try {
    config = JSON.parse(block[1]);
  } catch (e) {
    return stop(`${file}: the json block under "## Verify" is invalid (${e.message})`);
  }
  if (!config.packages || typeof config.packages !== "object") stop(`${file}: "packages" is missing in the Verify block`);
  for (const [name, p] of Object.entries(config.packages)) {
    p.dir = posix.normalize(p.path ?? name).replace(/\/$/, "");
    if (p.dir.startsWith("..") || posix.isAbsolute(p.dir)) stop(`${file}: package "${name}" is outside the repository`);
    if (!existsSync(p.dir)) stop(`${file}: folder "${p.dir}" of package "${name}" does not exist`);
    p.checks = Object.fromEntries(Object.entries(p.checks ?? {}).map(([k, c]) => [k, typeof c === "string" ? { run: c } : c]));
  }
  return { source: file, ...config };
}

function discover() {
  const packages = {};
  for (const file of lines(tryGit("ls-files", "-co", "--exclude-standard", "--", "package.json", "**/package.json"))) {
    if (/(^|\/)(node_modules|fixtures?|__fixtures__|templates?|examples?)\//.test(file) || !existsSync(file)) continue;
    const dir = posix.dirname(file);
    const scripts = manifestOf(dir).scripts ?? {};
    const run = lockOf(dir)?.run ?? "npm run";
    const checks = {};
    for (const s of ["lint", "typecheck", "test"])
      if (scripts[s] && !/no test specified/.test(scripts[s])) checks[s] = { run: `${run} ${s}` };
    if (Object.keys(checks).length) packages[dir === "." ? "root" : dir] = { dir, checks };
  }
  return { source: "package.json scripts", packages };
}

const config = fromProfile() ?? discover();
const all = config.packages;
const known = Object.keys(all);
if (!known.length) stop('no packages with checks found. Describe them under "## Verify" in .claude/sdd-profile.md');

// ---------- dependencies ----------
const isLink = (path) => lstatSync(path, { throwIfNoEntry: false })?.isSymbolicLink() ?? false;
/** Usable only as a real node_modules folder: a fresh worktree has none, and a link to another checkout breaks tools. */
function depsOk({ dir }) {
  const m = manifestOf(dir);
  if (!m) return true; // not a Node package: its own checks report what is missing
  if (isLink(join(dir, "node_modules"))) return false;
  if (!Object.keys({ ...m.dependencies, ...m.devDependencies }).length) return true;
  return [dir, lockOf(dir)?.dir].some((d) => d && existsSync(join(d, "node_modules")) && !isLink(join(d, "node_modules")));
}
const logName = (...parts) => join(OUT, `${parts.join("-").replace(/[^A-Za-z0-9]+/g, "-").replace(/^-+/, "")}.log`);
const env = { ...process.env, CI: process.env.CI ?? "true" }; // no watch mode
function run(command, cwd, log) {
  const fd = openSync(log, "w");
  const started = Date.now();
  const r = spawnSync(command, { cwd, env, shell: true, stdio: ["ignore", fd, fd] });
  closeSync(fd);
  return { code: r.status ?? 1, seconds: Math.round((Date.now() - started) / 1000) };
}
function prepareOut() {
  mkdirSync(OUT, { recursive: true });
  writeFileSync(join(OUT, ".gitignore"), "*\n"); // never committed, and git status stays clean
}

if (opts.bootstrap) {
  prepareOut();
  const done = new Set();
  let failed = false;
  for (const name of known) {
    const p = all[name];
    if (manifestOf(p.dir) ? depsOk(p) : !p.install) continue;
    const lock = lockOf(p.dir);
    const [command, cwd] = p.install ? [p.install, p.dir] : lock ? [lock.install, lock.dir] : [];
    if (!command) {
      console.error(`verify: ${name} has no lockfile and no "install" command in the profile; install it yourself`);
      failed = true;
      continue;
    }
    if (done.has(`${cwd}|${command}`)) continue;
    done.add(`${cwd}|${command}`);
    // Remove only the link itself, never the files it points to.
    for (const d of new Set([p.dir, cwd])) if (isLink(join(d, "node_modules"))) unlinkSync(join(d, "node_modules"));
    const log = logName(name, "install");
    console.log(`verify: installing ${name}: ${command}`);
    if (run(command, cwd, log).code !== 0) {
      console.error(`verify: install failed in ${name}, see ${log.replaceAll("\\", "/")}`);
      failed = true;
    }
  }
  if (!failed) console.log("verify: every package has its dependencies installed");
  process.exit(failed ? 1 : 0);
}

// ---------- which packages ----------
let mode = "full";
let base = "";
let selected = known;
if (opts.names.length) {
  mode = opts.full ? "full, named packages" : "packages";
  const byDir = (n) => known.find((k) => k === n || all[k].dir === n.replace(/\/$/, ""));
  selected = opts.names.map((n) => byDir(n) ?? stop(`unknown package "${n}" (known: ${known.join(", ")})`));
} else if (!opts.full) {
  mode = "quick";
  const candidates = opts.base ? [opts.base] : [config.base, "origin/HEAD", "origin/main", "main", "origin/master", "master"].filter(Boolean);
  base = candidates.map((c) => tryGit("merge-base", "HEAD", c)).find(Boolean) ?? "";
  if (!base) stop(`no base to compare with (tried ${candidates.join(", ")}); pass --base <ref>`);
  const changed = [...lines(git("diff", "--name-only", base)), ...lines(git("ls-files", "-o", "--exclude-standard"))];
  const inside = (k, f) => f.startsWith(`${all[k].dir}/`);
  const owner = (f) => known.filter((k) => all[k].dir !== "." && inside(k, f));
  selected = known.filter((k) => changed.some((f) => (all[k].dir === "." ? !owner(f).length : inside(k, f))));
}
if (opts.e2e && !config.e2e?.run) stop('--e2e needs "e2e": { "run": "<command>" } in the Verify block of .claude/sdd-profile.md');

const checks = selected.flatMap((name) =>
  Object.entries(all[name].checks)
    .filter(([, c]) => opts.full || !c.fullOnly)
    .map(([check, c]) => ({ name, check, dir: all[name].dir, ...c })),
);
if (opts.e2e) checks.push({ name: "e2e", check: "e2e", dir: ".", ...config.e2e });

const where = `${mode}${base ? `, base ${base.slice(0, 12)}` : ""}, from ${config.source}`;
if (!checks.length) {
  if (mode !== "quick") stop(`no checks to run (${where})`);
  console.log(`verify (${where}): nothing to check, no package changed.`);
  process.exit(0);
}

const need = new Set(selected);
for (const n of [...selected.flatMap((s) => all[s].needs ?? []), ...(opts.e2e ? (config.e2e.needs ?? []) : [])])
  need.add(all[n] ? n : stop(`"needs" names an unknown package "${n}"`));
const missing = [...need].filter((n) => !depsOk(all[n]));
if (missing.length) {
  console.error(`verify: no real node_modules in: ${missing.join(", ")} (fresh worktree, or a link to another checkout). Run with --bootstrap first.`);
  if (!opts.dry) process.exit(2);
}
if (opts.dry) {
  console.log(`verify (${where}) would run:`);
  for (const c of checks) console.log(`  ${c.name}: ${c.run}`);
  process.exit(0);
}

// ---------- run ----------
const portOpen = (port) =>
  new Promise((resolve) => {
    const socket = connect({ port, host: "localhost" });
    const end = (open) => (socket.destroy(), resolve(open));
    socket.setTimeout(1000, () => end(false)).on("connect", () => end(true)).on("error", () => end(false));
  });

const NAMES = /^\s*(FAIL |FAILED |--- FAIL|not ok \d)/;
const MARKS = /^\s*(×|✗|✖)/;
const ERRORS = /(^\s*error: | error |error TS|AssertionError|Error:|ECONNREFUSED|Expected|Received|expected|panic:)/;
const COUNTS = [/Tests\s+(\d+) passed/, /^(?:#|ℹ) pass (\d+)/, /\b(\d+) passed/];
const unique = (list) => [...new Set(list.map((l) => l.trim()))];

function describeFailure(log) {
  const text = lines(readFileSync(log, "utf8").replace(/\u001b\[[0-9;]*[A-Za-z]/g, ""));
  const byName = text.filter((l) => NAMES.test(l));
  const tests = unique((byName.length ? byName : text.filter((l) => MARKS.test(l))).filter((l) => !/failing tests:/.test(l)));
  let errors = text.filter((l) => ERRORS.test(l) && !NAMES.test(l) && !MARKS.test(l)).slice(0, 15);
  if (!tests.length && !errors.length) errors = text.slice(-15);
  return { tests, errors: errors.map((l) => l.slice(0, 300)) };
}
function countPassed(log) {
  const text = lines(readFileSync(log, "utf8").replace(/\u001b\[[0-9;]*[A-Za-z]/g, "")).reverse();
  for (const re of COUNTS) for (const l of text) if (re.test(l)) return ` (${re.exec(l)[1]} passed)`;
  return "";
}

prepareOut();
rmSync(join(OUT, "summary.md"), { force: true }); // an interrupted run must not leave an old verdict behind
for (const f of readdirSync(OUT)) if (f.endsWith(".log")) rmSync(join(OUT, f));

const rows = [];
const details = [];
let failures = 0;
let skipped = 0;
for (const c of checks) {
  let result;
  let seconds = 0;
  if (c.skipIfPortOpen && (await portOpen(c.skipIfPortOpen))) {
    skipped++;
    result = `SKIP (port ${c.skipIfPortOpen} is in use; stop that process and re-run)`;
  } else {
    const log = logName(c.name, c.check);
    const r = run(c.run, c.dir, log);
    seconds = r.seconds;
    if (r.code === 0) result = `pass${countPassed(log)}`;
    else {
      failures++;
      result = `FAIL (exit ${r.code})`;
      const { tests, errors } = describeFailure(log);
      details.push(`### ${c.name} · ${c.check}`, `Log: \`${log.replaceAll("\\", "/")}\``);
      if (tests.length) details.push("Failing tests:", "```", ...tests.slice(0, 60), ...(tests.length > 60 ? [`… ${tests.length - 60} more in the log`] : []), "```");
      if (errors.length) details.push("First errors:", "```", ...errors, "```");
      details.push("");
    }
  }
  rows.push(`| ${c.name} | \`${c.check}\` | ${result} | ${seconds}s |`);
  console.log(`${c.name.padEnd(18)} ${c.check.padEnd(12)} ${result}`);
}

const verdict = failures ? "FAILURES" : skipped ? `no failures, ${skipped} skipped` : "all pass";
writeFileSync(
  join(OUT, "summary.md"),
  [
    "# Verify summary",
    "",
    `Mode: ${where} · ${new Date().toISOString().slice(0, 19)}Z · HEAD \`${tryGit("rev-parse", "--short", "HEAD") || "none"}\``,
    `Verdict: ${verdict}`,
    "",
    "| Package | Check | Result | Time |",
    "|---------|-------|--------|------|",
    ...rows,
    "",
    ...(details.length ? ["## Failures (failing test names, then first errors; full logs in .verify/)", "", ...details] : []),
  ].join("\n"),
);
console.log(`verdict: ${verdict}\nsummary: .verify/summary.md`);
process.exit(failures ? 1 : 0);
