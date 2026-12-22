// Tests of the read-only Bash guard shipped in architecture-review and sdd-engineering
// (identical copies, see check-marketplace.mjs): node --test scripts/*.test.mjs
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { classify } from "../plugins/architecture-review/hooks/readonly-bash.mjs";

const HOOK = fileURLToPath(new URL("../plugins/architecture-review/hooks/readonly-bash.mjs", import.meta.url));

test("allows read-only inspection, lint, typecheck and test commands", () => {
  for (const cmd of [
    "git diff --name-only main...HEAD",
    "cd server && pnpm lint",
    "git log --oneline | head -20",
    "pnpm exec vitest run test/x.test.ts",
    "cd client && pnpm exec vitest run src/a.test.tsx && pnpm typecheck",
    "git status",
    "git grep -n \"a > b\" -- client",
    "git diff main...HEAD | grep -c foo | wc -l",
    "cat AGENTS.md",
    "ls -la .claude",
    "node --test .claude/hooks/",
    "pnpm test",
    "pnpm run lint",
    "npm run lint",
    "npm test -- src/a.test.ts",
    "yarn typecheck",
  ]) {
    assert.equal(classify(cmd).allow, true, cmd);
  }
});

test("blocks write flags and mutating commands", () => {
  for (const cmd of [
    "pnpm lint --fix",
    "pnpm exec vitest run -u",
    "pnpm exec vitest run --update",
    "git checkout main",
    "git commit -m x",
    "git push",
    "pnpm install",
    "sed -i s/a/b/ file",
    "rm -rf x",
    "git log --output=out.txt",
    "node -e 1",
    "node --test --eval 1",
    "node script.mjs",
  ]) {
    assert.equal(classify(cmd).allow, false, cmd);
  }
});

test("blocks chaining, redirects and substitution", () => {
  for (const cmd of [
    "git diff > out.txt",
    "cat a; rm b",
    "cat a || rm b",
    "cat a & rm b",
    "echo $(rm -rf x)",
    "cat \"$(rm -rf x)\"",
    "cat `rm x`",
    "cat a < b",
    "git diff | tee out.txt",
    "git diff | sort -o out.txt",
    "ls\nrm x",
    "cat \"unterminated",
  ]) {
    assert.equal(classify(cmd).allow, false, cmd);
  }
});

test("quoted text that merely mentions a command is not scanned", () => {
  assert.equal(classify("git grep \"rm -rf; x\" -- server").allow, true);
  assert.equal(classify("git grep -n 'a\\b' -- server").allow, true);
  assert.equal(classify("git grep -n \"say \\\"hi\\\"; x\" -- server").allow, true);
});

test("regression: escaped quotes cannot hide metacharacters", () => {
  for (const cmd of [
    String.raw`ls \' ; touch pwned ; \'`,
    String.raw`ls \" ; rm -rf src ; \"`,
    String.raw`cat \' > out.txt \'`,
    String.raw`cd D:\Workspace`,
  ]) {
    assert.equal(classify(cmd).allow, false, cmd);
  }
});

test("regression: flags that run programs or write files are blocked", () => {
  for (const cmd of [
    "git grep -Orm -l TODO",
    "git grep -nOrm TODO",
    "git grep --open-files-in-pager=rm TODO",
    "git diff --ext-diff main",
    "git log -p --textconv",
    "git diff | sort --compress-program=sh -S 1",
    "git diff | sort -T /tmp",
    "git diff | sort --temporary-directory=/tmp",
    "git diff | sort -no out.txt",
    "pnpm test --reporter=json --outputFile=x.json",
    "pnpm exec vitest run --outputFile.json=x.json",
    "node --test --test-reporter-destination=x.txt .claude/hooks/",
  ]) {
    assert.equal(classify(cmd).allow, false, cmd);
  }
});

test("regression: quoted flags are still flags", () => {
  for (const cmd of [
    `git grep "--open-files-in-pager=echo hi;" x`,
    `git log | sort "--output=x.txt"`,
    `git diff "--output=x"`,
    `git diff '--ext-diff'`,
    `git grep "-Orm" TODO`,
    `pnpm lint "--fix"`,
  ]) {
    assert.equal(classify(cmd).allow, false, cmd);
  }
});

test("regression: brace expansion and globs cannot smuggle flags", () => {
  for (const cmd of [
    `git grep {"-Osh -c id",} x`,
    "git diff {--output=x.txt,}",
    "git diff HEAD | sort {-ox.txt,}",
    "cat *",
    "ls ?",
    "cat [a]",
  ]) {
    assert.equal(classify(cmd).allow, false, cmd);
  }
  // Quoted, they are plain text.
  assert.equal(classify("git grep -n '{a,b}' -- server").allow, true);
  assert.equal(classify("pnpm exec vitest run --exclude '**/*.it.test.ts'").allow, true);
});

test("regression: abbreviated long options are blocked", () => {
  for (const cmd of [
    "git grep --open='echo PWNED' AGENTS",
    "git diff | sort --out=s1.txt",
    "git diff | sort -S 1 --compress=sh",
    "git diff | sort --temp=/x",
    "git show --textc",
    "git diff --ext",
    "git log --outp=x",
    "pnpm exec vitest run --upd",
    "pnpm test --coverage.reportsDirectory=src",
    "pnpm exec vitest run --config=x.mjs",
  ]) {
    assert.equal(classify(cmd).allow, false, cmd);
  }
});

test("regression: newlines block even inside quotes (backslash-newline continuation)", () => {
  for (const cmd of [
    'git diff "--out\\\nput=/tmp/x"',
    'pnpm test "\\\n--globalSetup=x.js"',
    'git diff | sort "-\\\no" x',
    'node --test "\\\n--eval=1"',
    "git grep 'a\nb'",
    'git grep "a\r\nb"',
  ]) {
    assert.equal(classify(cmd).allow, false, JSON.stringify(cmd));
  }
});

test("regression: pnpm forwards args, so only allowlisted ones pass", () => {
  for (const cmd of [
    "pnpm lint -o src/index.ts",
    "pnpm lint src",
    "pnpm typecheck --incremental --tsBuildInfoFile src/x.ts",
    "pnpm typecheck --generateTrace ../t",
    "pnpm exec vitest run --globalSetup=x.mjs",
    "pnpm test --reporter=./evil.mjs",
    "pnpm exec vitest run -t --globalSetup=x.mjs",
    "pnpm exec vitest run -t",
    "pnpm --filter server test",
    "npm run lint -- --fix",
    "npm test --script-shell=evil",
    "npm --prefix x test",
    "npm exec vitest run",
    "npm run build",
    "yarn add x",
  ]) {
    assert.equal(classify(cmd).allow, false, cmd);
  }
  for (const cmd of [
    "pnpm exec vitest run -t 'my test' src/a.test.ts",
    "pnpm test --reporter=dot",
    "pnpm test -- src/a.test.ts",
    "pnpm exec vitest run --exclude='**/*.it.test.ts'",
  ]) {
    assert.equal(classify(cmd).allow, true, cmd);
  }
});

test("read-only flags that look similar stay allowed", () => {
  for (const cmd of [
    "git log --oneline -5",
    "git diff -U0 main",
    "git diff --no-ext-diff main",
    "git ls-files --others --exclude-standard",
    "git grep -o foo -- server",
    "pnpm exec vitest run --exclude '**/*.it.test.ts'",
    "cd server && pnpm exec vitest run .it.test",
    "git diff main...HEAD | sort | head -20",
  ]) {
    assert.equal(classify(cmd).allow, true, cmd);
  }
});

test("blocks empty and non-string commands", () => {
  for (const cmd of ["", "   ", undefined, null, 42, {}]) {
    const r = classify(cmd);
    assert.equal(r.allow, false);
    assert.ok(r.reason.length > 0);
  }
});

const AGENT = "some-plugin:reviewer";
function runHook(input, ...guarded) {
  const stdin = typeof input === "string" ? input : JSON.stringify(input);
  return spawnSync(process.execPath, [HOOK, ...guarded], { input: stdin, encoding: "utf8" });
}

test("a guarded agent: exit 0 on allowed, 2 on blocked, missing or non-string commands", () => {
  const run = (tool_input) => runHook({ agent_type: AGENT, tool_input }, "other:agent", AGENT);
  assert.equal(run({ command: "git status" }).status, 0);
  const blocked = run({ command: "rm -rf x" });
  assert.equal(blocked.status, 2);
  assert.match(blocked.stderr, /readonly-bash/);
  assert.equal(run({ command: 5 }).status, 2);
  assert.equal(run({}).status, 2);
  assert.equal(run(undefined).status, 2);
});

test("the main session, other agents and unreadable input are never blocked", () => {
  const tool_input = { command: "rm -rf x" };
  assert.equal(runHook({ tool_input }, AGENT).status, 0); // main session: no agent_type
  assert.equal(runHook({ agent_type: "Explore", tool_input }, AGENT).status, 0);
  assert.equal(runHook({ agent_type: "reviewer", tool_input }, AGENT).status, 0); // the project's own agent
  assert.equal(runHook({ agent_type: AGENT, tool_input }).status, 0); // nothing guarded
  for (const bad of ["{not json", "", "null", "[]", "5"]) assert.equal(runHook(bad, AGENT).status, 0, bad);
});
