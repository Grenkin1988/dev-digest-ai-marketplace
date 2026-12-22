# engineering-practices

14 coding skills for TypeScript projects: frontend, backend, data, testing, security and documentation. Each one gives Claude
concrete rules, examples and review checklists for one topic. They work in any project, and your own documented rules always win.

## Installation

```
/plugin marketplace add Grenkin1988/dev-digest-ai-marketplace
/plugin install engineering-practices@dev-digest
```

You don't need this step if you install [sdd-engineering](../sdd-engineering) or [architecture-review](../architecture-review):
both bring this plugin with them.

## How to use it

**Just work.** Claude reads the skills' descriptions and loads the right one when your task matches. "Add an endpoint that
cancels an order" is enough to bring in the backend layering, Fastify and Zod rules.

**Or name a skill** when you want to be sure, or want a review:

```
/engineering-practices:onion-architecture where should the refund logic live?
/engineering-practices:react-best-practices review src/components/OrderTable
/engineering-practices:postgresql-table-design design tables for invoices with line items
```

**In your own agents**, preload a skill by its full name:

```yaml
skills:
  - engineering-practices:onion-architecture
```

If that agent ships in a plugin, add `engineering-practices` to the plugin's `dependencies`.

## Skills

Call a skill with `/engineering-practices:<skill>`.

### Frontend

| Skill | Use it to |
|---|---|
| `frontend-architecture` | Decide where components, hooks, helpers, constants and business logic live; split a large component; review imports and barrels |
| `react-best-practices` | Avoid React anti-patterns; get state, effects and hooks right |
| `next-best-practices` | Work with the Next.js App Router: file conventions, server components, data patterns, metadata, bundling. Claude loads it by itself; it isn't in the `/` menu |
| `react-testing-library` | Set up and write component and hook tests |

### Backend and data

| Skill | Use it to |
|---|---|
| `onion-architecture` | Decide which layer code belongs to; add a module; wire dependencies; review layering |
| `fastify-best-practices` | Write routes, plugins, hooks, validation and error handling |
| `drizzle-orm-patterns` | Write schemas, queries, relations, transactions and migrations |
| `postgresql-table-design` | Choose types, keys, indexes and constraints |

### Everywhere

| Skill | Use it to |
|---|---|
| `typescript-expert` | Solve type-level problems, slow type checks, monorepo and migration questions |
| `zod` | Define schemas, parse input, handle errors, infer types |
| `unit-testing` | Write unit tests that don't flake: fixed clock, cleanup, only I/O mocked, no real LLM calls |
| `security` | Review or write code that handles auth, user input, secrets, uploads or LLM output (OWASP Top 10:2025) |
| `mermaid-diagram` | Draw flowcharts, sequence, class, ER and state diagrams in markdown |
| `engineering-insights` | Save what a session learned to the module's `INSIGHTS.md` |

## Fitting them to your project

- **Paths in the skills are examples**, such as `src/modules/<name>/service.ts`. Claude maps them to your folders.
- **Your rules win.** Write your layers, folder conventions and exceptions in `AGENTS.md` or `CLAUDE.md`. Two or three lines such as
  "queries live in `*.store.ts`" are enough.
- **Another stack?** The ring rules of `onion-architecture`, plus `security` and `mermaid-diagram`, don't depend on the framework.
- **`engineering-insights` writes files.** It only adds entries to an `INSIGHTS.md` that already exists; in a project without
  one, it asks before creating it. Claude may use it by itself at the end of a session.

## Configuration, permissions and network

- **Reading skill files.** Many skills keep details in extra files next to `SKILL.md`. Claude Code asks before reading them, because
  they are outside your project. To allow it once and for all, add this to your settings:

  ```json
  { "permissions": { "allow": ["Read(~/.claude/plugins/cache/dev-digest/**)"] } }
  ```

- **Script.** `typescript-expert` includes a diagnostic script (`scripts/ts_diagnostic.py`) that needs Python 3. Claude runs it only with
  your permission.
- The plugin has no hooks or MCP servers and contacts no hosts.

## Troubleshooting

| Problem | What to do |
|---|---|
| Claude doesn't use a skill | Call it by name, or mention the topic ("follow our layering rules") |
| A skill suggests a folder you don't have | Add your layout to `AGENTS.md`; it takes precedence |
| Claude keeps asking to read files in `.claude/plugins/cache` | Add the permission rule above |

## Licences

See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
