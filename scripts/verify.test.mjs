// Tests of the verify script shipped in sdd-engineering: node --test scripts/*.test.mjs
import assert from "node:assert/strict";
import { execFile, execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, describe, test } from "node:test";
import { fileURLToPath } from "node:url";

const VERIFY = fileURLToPath(new URL("../plugins/sdd-engineering/skills/run-plan/scripts/verify.mjs", import.meta.url));
const dirs = [];
// A nested `node --test` must not think it reports to this test run.
const { NODE_TEST_CONTEXT: _, ...env } = process.env;
after(() => dirs.forEach((d) => rmSync(d, { recursive: true, force: true })));

function repo(files) {
  const dir = mkdtempSync(join(tmpdir(), "verify-test-"));
  dirs.push(dir);
  const git = (...args) => execFileSync("git", args, { cwd: dir, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
  const write = (path, content) => {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), typeof content === "string" ? content : JSON.stringify(content));
  };
  for (const [path, content] of Object.entries(files)) write(path, content);
  git("init", "-q", "-b", "main");
  for (const [k, v] of [["user.email", "t@example.com"], ["user.name", "t"], ["core.autocrlf", "false"]]) git("config", k, v);
  git("add", "-A");
  git("commit", "-qm", "one");
  const verify = (...args) =>
    new Promise((done) =>
      execFile(process.execPath, [VERIFY, ...args], { cwd: dir, env }, (error, stdout, stderr) => done({ code: error?.code ?? 0, out: stdout + stderr })),
    );
  return { dir, git, write, verify, summary: () => readFileSync(join(dir, ".verify/summary.md"), "utf8") };
}
const profile = (config) => `# Profile\n\n## Verify\n\n\`\`\`json\n${JSON.stringify(config, null, 2)}\n\`\`\`\n`;
const ok = 'node -e "console.log(1)"';

describe("verify.mjs", { concurrency: 4 }, () => {
  test("without a profile: discovers package.json scripts, passes, keeps git status clean", async () => {
    const r = repo({ "a/package.json": { scripts: { test: ok, lint: ok } }, "b/package.json": { scripts: { start: ok } } });
    const { code, out } = await r.verify("--full");
    assert.equal(code, 0, out);
    assert.match(r.summary(), /\| a \| `lint` \| pass/);
    assert.doesNotMatch(r.summary(), /\| b \|/);
    assert.ok(r.summary().includes(`HEAD \`${r.git("rev-parse", "--short", "HEAD").trim()}\``));
    assert.equal(r.git("status", "--porcelain"), "");
  });

  // Node picks the reporter by version when the output is not a terminal, so test both.
  for (const reporter of ["spec", "tap"]) test(`a failing check (${reporter} output): exit 1, failing test names and errors in the summary`, async () => {
    const r = repo({
      "package.json": { scripts: { test: `node --test --test-reporter=${reporter}` } },
      "x.test.js": "const t=require('node:test');t('adds numbers',()=>{throw new Error('boom 42')});",
    });
    assert.equal((await r.verify("--full")).code, 1);
    assert.match(r.summary(), /Verdict: FAILURES/);
    assert.match(r.summary(), /adds numbers/);
    assert.match(r.summary(), /boom 42/);
  });

  test("quick mode checks only changed packages, including untracked files", async () => {
    const r = repo({ "a/package.json": { scripts: { test: ok } }, "b/package.json": { scripts: { test: ok } } });
    assert.match((await r.verify()).out, /nothing to check/);
    r.write("b/new.txt", "x");
    const { out } = await r.verify("--dry-run");
    assert.match(out, /b: npm run test/);
    assert.doesNotMatch(out, / a: /);
  });

  test("profile: named packages, fullOnly, needs and e2e", async () => {
    const r = repo({
      "svc/x.txt": "x",
      ".claude/sdd-profile.md": profile({
        packages: { api: { path: "svc", checks: { test: ok, build: { run: ok, fullOnly: true } } } },
        e2e: { run: ok, needs: ["api"] },
      }),
    });
    assert.doesNotMatch((await r.verify("api", "--dry-run")).out, /e2e|build/);
    assert.equal((await r.verify("api")).code, 0);
    assert.doesNotMatch(r.summary(), /build/);
    assert.equal((await r.verify("--full", "--e2e")).code, 0);
    assert.match(r.summary(), /build[\s\S]*e2e/);
  });

  test("missing or linked node_modules stop the run; bootstrap replaces the link, not its target", async () => {
    const r = repo({
      "a/package.json": { scripts: { test: ok }, dependencies: { x: "1" } },
      ".claude/sdd-profile.md": profile({
        packages: { a: { install: `node -e "require('fs').mkdirSync('node_modules')"`, checks: { test: ok } } },
      }),
      ".gitignore": "node_modules\nother\n",
    });
    assert.equal((await r.verify("--full")).code, 2);
    r.write("other/keep.txt", "keep");
    symlinkSync(join(r.dir, "other"), join(r.dir, "a/node_modules"), "junction");
    assert.equal((await r.verify("--full")).code, 2);
    const boot = await r.verify("--bootstrap");
    assert.equal(boot.code, 0, boot.out);
    assert.ok(existsSync(join(r.dir, "other/keep.txt")));
    assert.equal((await r.verify("--full")).code, 0);
  });

  test("a check on a busy port is reported as skipped, never as passed", async () => {
    const server = createServer().listen(0, "localhost");
    await new Promise((done) => server.once("listening", done));
    const r = repo({
      "a/x.txt": "x",
      ".claude/sdd-profile.md": profile({ packages: { a: { checks: { build: { run: ok, skipIfPortOpen: server.address().port } } } } }),
    });
    await r.verify("--full");
    server.close();
    assert.match(r.summary(), /SKIP/);
    assert.match(r.summary(), /Verdict: no failures, 1 skipped/);
  });

  test("bad input exits with 2", async () => {
    const r = repo({ "a/package.json": { scripts: { test: ok } } });
    for (const args of [["--nope"], ["ghost"], ["--e2e"], ["--base", "no-such-ref"]]) assert.equal((await r.verify(...args)).code, 2, args.join(" "));
    r.write(".claude/sdd-profile.md", "## Verify\n\n```json\n{ nope\n```\n");
    assert.match((await r.verify("--full")).out, /invalid/);
    assert.equal((await repo({ "README.md": "x" }).verify("--full")).code, 2);
  });
});
