---
name: skill-routing
description: Which coding skill applies to which files in the sdd-engineering workflow. Preloaded by implementation-planner and implementer so that a plan is written under the same rules as the code; not for use outside that workflow.
user-invocable: false
---

# Skill routing

implementation-planner and implementer both use this table, so a plan is written under the same
rules as the code. A file collects the union of every matching row.

## Catalog

The skills below ship in the `engineering-practices` plugin. Load one with the Skill tool under its full
name, for example `engineering-practices:zod`.

| Skill | Apply when the change touches |
|-------|-------------------------------|
| `onion-architecture` | backend code with layers: modules, routes, services, repositories, adapters, ports, job handlers, dependency wiring |
| `fastify-best-practices` | Fastify routes, plugins, hooks, app and server setup |
| `drizzle-orm-patterns` | Drizzle repositories, queries, relations, transactions, config |
| `postgresql-table-design` | Postgres tables, indexes, constraints, migration SQL |
| `zod` | Zod schemas: route contracts, config parsing, structured output, API clients |
| `typescript-expert` | every `.ts` / `.tsx` file |
| `frontend-architecture` | frontend code: placing or splitting components, hooks, helpers, constants |
| `react-best-practices` | React components and hooks |
| `next-best-practices` | Next.js routes, layouts, config, middleware, metadata |
| `react-testing-library` | React component tests |
| `unit-testing` | plain unit tests that need neither a database nor a browser |
| `security` | auth, user or third-party input, untrusted text (including LLM output), secrets, environment, `exec`/`spawn`, file paths, raw SQL, CORS, redirects, `innerHTML` |
| `mermaid-diagram` | a diagram in a markdown document |
| `engineering-insights` | the end of implementation, only in a project that keeps `INSIGHTS.md` files |

A row applies only if the project uses that technology. Check the manifest: a Vue project has
no `react-best-practices` row to apply, and an Express backend has no Fastify one.

## Project skills

The project may have its own skills. Glob `.claude/skills/*/SKILL.md`, read each `description`, and
route it the same way. A project skill wins over a catalog skill on the same topic. Never invoke
a skill that sets `disable-model-invocation`, or one that runs a pipeline, a PR gate or a
retrospective.

## Reporting

Plans and Implementation Reports have a skills table with one row per catalog skill and one per project
skill: the files it governs, or the reason it doesn't apply. Rows with the same reason may be
merged into one, naming every skill (`no React in this change: react-best-practices, …`).
