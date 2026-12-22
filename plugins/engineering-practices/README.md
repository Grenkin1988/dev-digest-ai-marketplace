# engineering-practices

Coding skills for TypeScript projects: frontend, backend, data, testing and security. Claude loads a skill when the task
matches its description. The `sdd-engineering` and `architecture-review` plugins use these skills as their shared rules.

## Installation

```
/plugin marketplace add Grenkin1988/dev-digest-ai-marketplace
/plugin install engineering-practices@dev-digest
```

## Components

| Skill | Invocation | Covers |
|---|---|---|
| `frontend-architecture` | `/engineering-practices:frontend-architecture` | Where components, hooks, helpers and constants live; import boundaries |
| `react-best-practices` | `/engineering-practices:react-best-practices` | React anti-patterns, state, hooks |
| `next-best-practices` | loaded by Claude only | Next.js App Router, server components, data fetching |
| `react-testing-library` | `/engineering-practices:react-testing-library` | Component tests |
| `onion-architecture` | `/engineering-practices:onion-architecture` | Backend layers, ports and adapters, dependency direction |
| `fastify-best-practices` | `/engineering-practices:fastify-best-practices` | Routes, plugins, validation, error handling |
| `drizzle-orm-patterns` | `/engineering-practices:drizzle-orm-patterns` | Schema, queries, relations, transactions |
| `postgresql-table-design` | `/engineering-practices:postgresql-table-design` | Types, indexes, constraints |
| `zod` | `/engineering-practices:zod` | Schema validation and type inference |
| `typescript-expert` | `/engineering-practices:typescript-expert` | Types, performance, tooling |
| `unit-testing` | `/engineering-practices:unit-testing` | Hermetic unit tests: fixed clock, cleanup, mocking only I/O |
| `security` | `/engineering-practices:security` | OWASP Top 10:2025, auth, injection, secrets, LLM output |
| `mermaid-diagram` | `/engineering-practices:mermaid-diagram` | Diagrams in markdown |
| `engineering-insights` | `/engineering-practices:engineering-insights` | Notes findings in a module's `INSIGHTS.md` |

## Written for one project

The skills are copied from the DevDigest repository; only one eval prompt was translated to English. Four of them contain its folder names, file paths and
conventions: `onion-architecture`, `frontend-architecture` (its `references/devdigest.md`), `unit-testing` and
`engineering-insights`. The rules are general; treat those paths as examples. If your conventions differ, say so in
your `CLAUDE.md`.

`engineering-insights` writes files: it appends to `INSIGHTS.md` in the module you work in. Claude may start it on its own at
the end of a session, because the `implementer` agent of `sdd-engineering` preloads it.

## Configuration, permissions and network

- Many skills keep details in extra files next to `SKILL.md`. Claude Code asks before reading them, because they are outside
  your project. To allow it once and for all, add this to your settings:

  ```json
  { "permissions": { "allow": ["Read(~/.claude/plugins/cache/dev-digest/**)"] } }
  ```

- `typescript-expert` ships a diagnostic script (`scripts/ts_diagnostic.py`) that needs Python 3. It runs only if Claude calls it, with
  your permission.
- The plugin has no hooks or MCP servers and contacts no hosts.

## Licences

See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
