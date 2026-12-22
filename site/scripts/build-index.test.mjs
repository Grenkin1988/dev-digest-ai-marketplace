import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { build, parseFrontmatter } from "./build-index.mjs";

function fixture(files) {
  const root = mkdtempSync(join(tmpdir(), "catalog-"));
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), typeof content === "string" ? content : JSON.stringify(content));
  }
  return root;
}

const run = (root) => build({ root, out: join(root, "out"), collectionsFile: join(root, "collections.json") });

test("frontmatter supports folded text and lists", () => {
  const { data, body } = parseFrontmatter("---\nname: a\ndescription: >\n  one\n  two\ntools:\n- Read\n- Grep\n---\nBody\n");
  assert.deepEqual(data, { name: "a", description: "one two", tools: ["Read", "Grep"] });
  assert.equal(body, "Body\n");
});

test("empty catalog produces an empty index", (t) => {
  const root = fixture({ ".claude-plugin/marketplace.json": { name: "m", plugins: [] } });
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const { index } = run(root);
  assert.deepEqual(index.entries, []);
  assert.deepEqual(JSON.parse(readFileSync(join(root, "out", "feed.json"), "utf8")).items, []);
});

test("indexes every component kind and skips broken input", (t) => {
  const root = fixture({
    ".claude-plugin/marketplace.json": { name: "m", plugins: [{ name: "p", source: "./plugins/p", tags: ["t"] }, { name: "gone", source: "./plugins/gone" }] },
    "plugins/p/.claude-plugin/plugin.json": { name: "p", version: "1.0.0", dependencies: ["q", { name: "r" }] },
    "plugins/p/skills/s/SKILL.md": "---\nname: s\ndescription: Skill\n---\n# Refactor **React**",
    "plugins/p/agents/a.md": "---\nname: a\ntools: Read, Bash(git diff:*, git log)\n---\nAgent",
    "plugins/p/commands/c.md": "Command",
    "plugins/p/hooks/hooks.json": { hooks: { PostToolUse: [{ matcher: "Edit", hooks: [{ type: "command", command: "fmt" }] }] } },
    "plugins/p/.mcp.json": { mcpServers: { db: { command: "node", args: ["server.js"] } } },
    "collections.json": { collections: [{ id: "c", title: "C", items: ["skill:p/s", "skill:p/nope"] }] },
  });
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const { index, warnings } = run(root);
  assert.deepEqual(index.entries.map((e) => e.id), ["plugin:p", "skill:p/s", "agent:p/a", "command:p/c", "hook:p/PostToolUse", "mcp:p/db"]);
  const [plugin, skill, agent] = index.entries;
  assert.deepEqual(plugin.dependencies, ["q", "r"]);
  assert.equal(skill.invocation, "/p:s");
  assert.equal(skill.bodyText, "Refactor React");
  assert.deepEqual(agent.tools, ["Read", "Bash(git diff:*, git log)"]);
  assert.deepEqual(index.collections[0].items, ["skill:p/s"]);
  assert.equal(warnings.length, 2);
});
