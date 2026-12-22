# Plugin Guidelines

Rules every plugin in the `dev-digest` marketplace must follow. They are based on the
[Claude Code plugin docs](https://code.claude.com/docs/en/plugins/create-marketplace) and on
problems other marketplace maintainers have hit in practice.

## 1. Layout

```
plugins/<plugin-name>/
├── .claude-plugin/
│   └── plugin.json          # manifest (the only file in this folder)
├── skills/<skill>/SKILL.md  # skills, invoked as /<plugin-name>:<skill>
├── agents/*.md              # subagents
├── hooks/hooks.json         # hooks, events wrapped in a top-level "hooks" key
├── .mcp.json                # MCP servers
└── README.md                # what the plugin does and how to use it
```

- Components are auto-discovered from these default folders. Do not list them in `plugin.json` unless you use a non-default path.
- Prefer **skills** over `commands/` (commands are legacy).
- A `CLAUDE.md` inside a plugin is **not** loaded. Put instructions in a skill.

## 2. Naming

- Plugin, skill and agent names are **kebab-case**: lowercase letters, digits and `-`.
- The `name` in `plugin.json` must be **identical** to the `name` of the plugin's entry in
  `.claude-plugin/marketplace.json`. Users install with `<name>@dev-digest`; a mismatch fails with
  `Plugin "<name>" not found in marketplace`.
- Names starting with `claude-`, `anthropic-`, `anthropics-` or `cc-plugin-`, or containing `official`
  next to `claude`/`anthropic`, are **reserved** and rejected.
- **Never rename a released plugin.** It breaks `enabledPlugins` and saved plugin config for every user.
  Change the visible label with `displayName`; if a rename is unavoidable, add it to `renames` in
  `marketplace.json` (see [RELEASES.md](RELEASES.md)).

## 3. Manifest (`plugin.json`)

Required: `name`. Expected in this repo: `name`, `version`, `description`, `author`, `repository`, `keywords`.

```json
{
  "name": "my-plugin",
  "version": "0.1.0",
  "description": "One sentence in English saying what the plugin does",
  "author": { "name": "Your Name", "url": "https://github.com/you" },
  "repository": "https://github.com/Grenkin1988/dev-digest-ai-marketplace",
  "keywords": ["topic"]
}
```

- `version` lives **only** in `plugin.json`, never in the marketplace entry.
- Do not add custom keys. Claude Code silently ignores unknown keys (so typos do nothing) and
  `claude plugin validate --strict` fails on them. Put free-form data under `metadata`.

## 4. Descriptions

- **Everything is in English**: every `description` (`marketplace.json` entries, `plugin.json`, SKILL.md and agent
  frontmatter), skill and agent text, READMEs and docs. CI rejects any non-Latin letters in repository text files.
- A skill `description` is what Claude uses to decide when to invoke the skill. Say **what it does and
  when to use it**, in one or two sentences.
- Use `disable-model-invocation: true` in SKILL.md frontmatter for skills that must only run when the user
  calls them explicitly (anything with side effects).

## 5. Self-contained plugins and paths

- When a plugin is installed, **only its own folder** is copied to
  `~/.claude/plugins/cache/<marketplace>/<plugin>/<version>/`. No `../` paths, no symlinks pointing outside the
  plugin, no shared files elsewhere in the repo.
- **Plugins are public and work in any project.** Name no source project, its packages, folders or line numbers in skills,
  agents or scripts. Use neutral examples, say that paths are examples, and let the user's project docs win. Origin and copyright
  belong in `THIRD_PARTY_NOTICES.md`. CI rejects known project names and personal home folders.
- **Declare what you use.** An agent or skill that refers to `other-plugin:component` needs `other-plugin` in `dependencies`.
  CI checks that the dependency is declared and the component exists.
- Every path in `plugin.json` is relative to the plugin root and starts with `./`.
- In hooks and MCP configs use `${CLAUDE_PLUGIN_ROOT}` for files shipped with the plugin. It changes on every
  version, so store persistent state (caches, `node_modules`) in `${CLAUDE_PLUGIN_DATA}`.
- Quote these variables in shell commands: `"${CLAUDE_PLUGIN_ROOT}"/scripts/run.sh`.
- Use forward slashes `/` in all paths and LF line endings (enforced by `.gitattributes`).
- Do not use Git LFS or submodules for plugin files: installs fetch LFS pointers, not content.

## 6. Hooks, MCP servers and scripts

- `hooks/hooks.json` must wrap events in a top-level `"hooks"` object, otherwise hooks are silently not registered.
- Hook scripts read the event JSON from stdin and must be fast; a blocking hook exits non-zero with a clear message.
- MCP servers and scripts must not download and execute code at runtime.
- Anything that asks the user for values (API keys, URLs) goes through `userConfig`; secrets use
  `"sensitive": true`. See [SECURITY.md](SECURITY.md).

## 7. Documentation

Each plugin has a `README.md` with:

- what it does, in one paragraph;
- the install command: `/plugin install <name>@dev-digest`;
- a table of components with their namespaced invocation (`/<plugin-name>:<skill>`);
- any required configuration, permissions, external services or network hosts.

Add the plugin to the table in the root [README.md](../README.md).

## 8. Testing before a PR

```
claude plugin validate . --strict
node scripts/check-marketplace.mjs .
claude --plugin-dir ./plugins/<plugin-name>
```

In the `--plugin-dir` session: run each skill once end to end, trigger each hook, and check that MCP servers start
(`/mcp`). After edits, `/reload-plugins` picks up changes without restarting.

Finally, install it the way users will:

```
claude plugin marketplace add ./
claude plugin install <plugin-name>@dev-digest
```

`claude plugin validate` does not catch a missing source folder, a wrong remote `repo`, or reserved marketplace
names; only a real install does.
