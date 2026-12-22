# Dev Digest AI Marketplace

A plugin marketplace for [Claude Code](https://code.claude.com/docs/en/plugins/create-marketplace).
Marketplace name (what goes after `@`): **`dev-digest`**.

## Installation

In a Claude Code session:

```
/plugin marketplace add Grenkin1988/dev-digest-ai-marketplace
/plugin install sdd-engineering@dev-digest
```

Or from a terminal:

```
claude plugin marketplace add Grenkin1988/dev-digest-ai-marketplace
claude plugin install sdd-engineering@dev-digest
```

Auto-update is off by default for third-party marketplaces. Turn it on in `/plugin` → Marketplaces, or update
manually: `claude plugin marketplace update dev-digest`.

### For teams

Add this to your project's `.claude/settings.json`:

```json
{
  "extraKnownMarketplaces": {
    "dev-digest": {
      "source": { "source": "github", "repo": "Grenkin1988/dev-digest-ai-marketplace" },
      "autoUpdate": true
    }
  },
  "enabledPlugins": {
    "sdd-engineering@dev-digest": true
  }
}
```

`enabledPlugins` does not install anything by itself: each team member runs
`claude plugin install sdd-engineering@dev-digest --scope project` once.

## Documentation

| Document | Covers |
|---|---|
| [CONTRIBUTING.md](CONTRIBUTING.md) | Contribution workflow: branches, commits, PRs, adding a plugin |
| [docs/PLUGIN-GUIDELINES.md](docs/PLUGIN-GUIDELINES.md) | Requirements for plugin structure, naming, descriptions and testing |
| [docs/RELEASES.md](docs/RELEASES.md) | Versioning (SemVer), releases, rollback, and how updates reach users |
| [docs/SECURITY.md](docs/SECURITY.md) | Security rules for plugins and how to report a vulnerability |
| [docs/SITE-SPEC.md](docs/SITE-SPEC.md) | Specification of the catalog web app in [site/](site) |
| [docs/SDD-PLUGINS-SPEC.md](docs/SDD-PLUGINS-SPEC.md) | Specification of the Spec Driven Development plugins |
| [CODEOWNERS](CODEOWNERS) | Who is requested for review automatically |

## Plugins

| Plugin | Description |
|---|---|
| [sdd-engineering](plugins/sdd-engineering) | Spec Driven Development workflow: spec, audited plan, test-first implementation by lanes, review and retrospective. Installs the three plugins below |
| [engineering-practices](plugins/engineering-practices) | 14 coding skills: React, Next.js, Fastify, Drizzle, Postgres, Zod, TypeScript, architecture, testing, security, diagrams |
| [architecture-review](plugins/architecture-review) | Read-only agent that reviews a diff against the project's architecture |
| [research-tools](plugins/research-tools) | Read-only agent that answers one question with cited evidence |

## Repository layout

```
.claude-plugin/marketplace.json     catalog: marketplace name and plugin list
plugins/<plugin-name>/
  .claude-plugin/plugin.json        manifest: name, version, description
  skills/<skill>/SKILL.md           skills (invoked as /<plugin-name>:<skill>)
  agents/*.md                       subagents
  hooks/hooks.json                  hooks (events wrapped in a "hooks" key)
  .mcp.json                         MCP servers
scripts/check-marketplace.mjs       checks that claude plugin validate does not cover
scripts/release.mjs                 version bumps, release tags, rollback (see docs/RELEASES.md)
docs/                               guidelines, releases, security, site spec
site/                               searchable catalog web app for GitHub Pages (see site/README.md)
.github/workflows/validate.yml      CI validation on every PR and push to main
.github/workflows/release.yml       automatic <plugin>--v<version> tags after merge to main
.github/pull_request_template.md    PR template with a checklist
CODEOWNERS, CONTRIBUTING.md         reviewers and contribution workflow
```

## Adding a plugin

1. Copy `plugins/research-tools`, the smallest plugin, to `plugins/<new-name>` and replace its contents with your own.
2. In `plugin.json`, set `name` (kebab-case), an English `description`, and `version` `0.1.0`. Start a new `CHANGELOG.md`.
3. Add an entry to `.claude-plugin/marketplace.json` with the same `name` and `"source": "./plugins/<new-name>"`.
4. Check it locally:
   ```
   claude plugin validate . --strict
   node scripts/check-marketplace.mjs .
   claude --plugin-dir ./plugins/<new-name>
   ```
5. Add a row to the plugin table above.

Full steps are in [CONTRIBUTING.md](CONTRIBUTING.md).

## Rules

Short version; the full one is in [docs/PLUGIN-GUIDELINES.md](docs/PLUGIN-GUIDELINES.md).

- **Everything in English**: docs, READMEs, skill and agent text, and every `description` in `marketplace.json`,
  `plugin.json` and skill/agent frontmatter. CI checks this.
- **Version only in `plugin.json`**, never in `marketplace.json`. Users only get an update when `version` changes, so
  bump it (SemVer) in every PR that changes a plugin; CI enforces this.
- **The `name` in the marketplace entry and in `plugin.json` is identical.** Released plugins are not renamed: use
  `displayName` for the label, and `renames` in `marketplace.json` if a rename is unavoidable.
- **Plugins are self-contained.** Only the plugin folder is copied to the user's cache: no `../`, no symlinks out,
  no shared files outside the folder. Use `${CLAUDE_PLUGIN_ROOT}` in hooks and MCP configs, and
  `${CLAUDE_PLUGIN_DATA}` for persistent data.
- **No custom keys in JSON.** Claude Code ignores unknown keys (a typo silently does nothing) and `--strict` in CI
  rejects them. Put free-form data in `metadata`.
- **No Git LFS or submodules** for plugin files.
- **Forward slashes `/` in paths**, LF line endings (see `.gitattributes`).
- **Plugin names must not start with `claude-`, `anthropic-` or `cc-plugin-`**: they are reserved.
- **No secrets in the repository.** Plugins ask for tokens through `userConfig` with `"sensitive": true`.
- A `CLAUDE.md` inside a plugin is not loaded; put instructions in a skill.
