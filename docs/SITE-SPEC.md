# SITE-SPEC: marketplace catalog web app (GitHub Pages)

> Status: **v2**, 2026-12-22. Catalog rules come from [PLUGIN-GUIDELINES.md](PLUGIN-GUIDELINES.md)
> and [RELEASES.md](RELEASES.md). All code of the app lives in [`site/`](../site).

## 1. Goal and scope

Give users of the `dev-digest` marketplace one place to **find** an artifact ("I need a skill for X"),
**understand** what it does, and **install** it with a copy-paste. The UI must stay useful at 1 plugin and at 50.

Out of scope: ratings, comments, download counters, authentication, any server-side state, editing content.
Git and pull requests remain the only way to change the catalog.

## 2. Constraints

GitHub Pages serves static files only.

- The index is generated at build time from repository files; the browser downloads it as static JSON.
- Search runs in the browser. No LLM calls: an API key cannot be kept on a public static site.
- No runtime requests to other hosts. Fonts are bundled with the app.
- Artifact content and UI text are in English (enforced by `scripts/check-marketplace.mjs`), so queries
  in other languages do not match.

## 3. Architecture

```
.claude-plugin/marketplace.json ─┐
plugins/**                       ├─▶ site/scripts/build-index.mjs ─▶ site/public/{data/,feed.json,feed.xml}
git history of plugin.json       │                                            │
site/collections.json          ──┘                          vite build ─▶ site/dist ─▶ GitHub Pages
```

| Layer | Choice |
|---|---|
| Frontend | React, TypeScript, Vite; hash routing (`#/...`), relative asset base so any repository name works |
| Search | MiniSearch, in memory |
| Markdown | markdown-it with raw HTML disabled |
| Graph | hand-written SVG, no graph library |
| Indexer | Node 22, built-in modules only |

## 4. Data model

`data/index.json` holds `marketplace` (name, repo), `entries`, `releases` and `collections`.
Markdown bodies are separate files under `data/bodies/`, loaded when a detail page opens.

Entry fields:

| Field | Notes |
|---|---|
| `id` | `plugin:<name>` or `<kind>:<plugin>/<name>` |
| `kind` | `plugin`, `skill`, `agent`, `command`, `hook`, `mcp` |
| `name`, `displayName`, `description`, `plugin` | from manifest or frontmatter |
| `keywords`, `author`, `version`, `updated` | inherited from the plugin; plugin keywords also include marketplace `tags` |
| `bodyText` | markdown stripped to text, at most 4000 characters |
| `bodyPath` | raw markdown for the detail page, if any |
| `githubUrl` | file or folder on GitHub |
| `invocation` | `/<plugin>:<skill-or-command>`, `<plugin>:<agent>` |
| `tools`, `model` | skill, agent, command frontmatter |
| `dependencies` | plugin only: `dependencies` in `plugin.json` |
| `health` | plugin only: missing README, description, keywords or version |

Sources:

- Skills `skills/*/SKILL.md`, agents `agents/*.md`, commands `commands/*.md`, hooks `hooks/hooks.json`
  (one entry per event), MCP servers `.mcp.json` or `mcpServers` in `plugin.json`.
- Plugins with a remote `source` are listed from their marketplace entry only; their contents are not indexed.
- **Releases** are derived from the git history of each `plugin.json`: every commit that changes `version`.
  The summary is the matching `CHANGELOG.md` section if the plugin has one, otherwise the commit subject.
  CI therefore needs full history.
- **Collections** are curated by hand in `site/collections.json`; unknown ids produce a warning.

A broken file is skipped with a warning; an empty catalog produces a valid empty index.

## 5. Features

| # | Feature | Priority |
|---|---|---|
| 1 | Full-content search with result cards and highlighted matches | P0 |
| 2 | Copy install command | P0 |
| 3 | Detail pages with deep links | P0 |
| 4 | Facets: kind, keyword, author, plugin | P1 |
| 5 | Command palette (Cmd/Ctrl+K) | P1 |
| 6 | What's new (release list) | P1 |
| 7 | Stats tiles | P1 |
| 8 | Getting started page | P1 |
| 9 | Dependency graph | P2 |
| 10 | Collections | P2 |
| 11 | Health badges | P2 |
| 12 | JSON Feed and RSS of releases | P2 |

## 6. Routes

| Route | Screen |
|---|---|
| `#/` | search hero, stats, latest releases, browse by kind |
| `#/search?q=&kind=&keyword=&author=&plugin=&sort=` | results and facets; all state is in the URL |
| `#/plugin/<name>` | contents, dependencies, README, releases |
| `#/artifact/<id>` | invocation, tools, install command, body |
| `#/collections`, `#/collections/<id>` | curated sets |
| `#/graph` | dependency graph |
| `#/whats-new` | all releases and feed links |
| `#/getting-started` | connect the marketplace, install, update |

## 7. UX

- Visual language: the Claude Design prototype (IBM Plex, dark and light themes, one colour per kind).
- Search weights: name, then keywords, description, body. Prefix and fuzzy matching. All query words must
  match; if nothing does, fall back to any word. Common filler words ("I need a skill for") are ignored.
- Facets: OR within one facet, AND between facets.
- "Copy install" copies `/plugin install <plugin>@dev-digest`; sub-artifacts copy their plugin's command.
- Keyboard: Cmd/Ctrl+K opens the palette, arrows move, Enter opens, Esc closes.
- Mobile: facets collapse behind a "Filters" button.
- Empty catalog: a message with links to Getting started and CONTRIBUTING.md.

## 8. CI/CD

`.github/workflows/pages.yml`: on pull requests, run indexer tests and build; on push to `main`,
also deploy to GitHub Pages. One-time setup: **Settings → Pages → Source: GitHub Actions**.

## 9. Later

Semantic search: precompute embeddings in CI and add them behind the search function in `site/src/search.ts`.
Embedding the query needs an in-browser model.

## 10. Acceptance criteria

- Search over name, description, keywords and body returns highlighted cards.
- The copied install command is correct.
- Deep links open and render README / SKILL.md.
- Facets filter and survive reload.
- Cmd/Ctrl+K leads to an artifact.
- Collections, graph, health badges and feeds are populated from the index.
- The indexer handles an empty `plugins/`; CI builds and deploys.
