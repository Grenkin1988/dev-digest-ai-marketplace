---
name: onion-architecture
description: "Onion Architecture (ports & adapters, dependency rule) for TypeScript backends: HTTP routes, services, repositories, contracts, dependency wiring, adapters and job handlers, with concrete rules for Fastify, Zod and Drizzle. Use whenever you create or change a backend module, add a route, service, use case, repository, query, adapter, port or job handler, decide where server code belongs, wire a dependency, or review a backend PR for layering, even if the user doesn't say 'architecture' (e.g. 'add an endpoint', 'where should this query go', 'new module', 'call Stripe from X', 'this route is too big'). Not for Fastify API details, Drizzle query syntax or Zod schema syntax: use fastify-best-practices / drizzle-orm-patterns / zod for those."
metadata:
  version: "2.0.0"
  tags: architecture, onion, hexagonal, clean-architecture, fastify, drizzle, zod, dependency-injection, backend
---

# Onion Architecture for backend modules

How backend code is layered, and why. Version 2.0.0. Sources are in [README.md](README.md).

One rule underlies everything: **source dependencies point inward only.** Inner rings
define interfaces (ports). Outer rings implement them. In Palermo's words, "all coupling
is toward the center". The payoff: business logic can be tested and changed without a
database, an HTTP framework or an external API, and an infrastructure swap doesn't reach the core.

**Paths are examples.** This skill uses one example layout: flat modules in `src/modules/<name>/`,
adapters in `src/adapters/`, shared contracts in `src/contracts/`, wiring in `src/container.ts`. Map each role to
the project's own folders first: read its `AGENTS.md`/`CLAUDE.md`, architecture docs and one or two
existing modules. Where the project's documented rules and this file disagree, the project wins.

**Scope.** This applies to new and changed code. Fix an old deviation when you're already
touching that code, never as a drive-by refactor (§6).

**Out of scope** (other skills): route/plugin/hook API → `fastify-best-practices`. Query,
relation and migration syntax → `drizzle-orm-patterns`. Schema design → `postgresql-table-design`.
Schema syntax → `zod`. Here, those tools only come up where they decide *which layer* code
goes in. With another framework or ORM the ring rules stay the same; only the import names change.

---

## 1. The rings, mapped to files

A layer is a **role a file plays**, not necessarily a folder. Flat modules work as well as layer folders.

| Ring | Typical files | May import | Must NOT import |
|---|---|---|---|
| **Domain** (core) | `constants.ts`, `helpers.ts`, pure modules like `pricing.ts`, optional `domain.ts` | other domain files, contract *types*, pure domain packages | `fastify`, `drizzle-orm`, the database client, adapters, the container, `process.env`, any I/O |
| **Application** | `service.ts`, use-case classes like `place-order.ts`, optional `ports.ts` | domain, its own `ports.ts`, shared port interfaces, the app's error types | `fastify`, `drizzle-orm`, the table schema, concrete adapters, `req`/`reply` |
| **Infrastructure** (driven adapters) | `repository.ts`, `repository/*.repo.ts`, `src/adapters/**` | `drizzle-orm`, the database client, SDKs, domain types | `fastify`, services, routes |
| **Presentation** (driving adapters) | `routes.ts`, job handlers, SSE or WebSocket endpoints, CLI commands | services, contracts, request-context helpers | `drizzle-orm`, the database client, repositories, concrete adapters |
| **Composition root** | `container.ts`, `app.ts`, the module registry | everything | — (the only place that knows every concrete class) |

Full rationale and the edge cases (platform code, type-only imports, shared contracts)
are in [references/layers.md](references/layers.md).

## 2. "Where does this code go?" (stop at the first yes)

1. **Pure decision, calculation, mapping or literal with no I/O?** → Domain: `helpers.ts` /
   `constants.ts` / a named pure module (`pricing.ts`). Inject anything impure (a clock, an
   exchange rate) as a function argument.
2. **It reads or writes the database?** → the module's repository. It's the *only* place that
   imports `drizzle-orm` or the table schema. In a multi-tenant app every query is scoped by the tenant id.
3. **It talks to an external system (HTTP API, git, LLM, filesystem, secrets, queue)?** →
   an adapter behind a port interface, exposed by the composition root, with a
   test double. See [references/adapters.md](references/adapters.md).
4. **It orchestrates steps (load → decide → persist → call out → emit)?** → a service method
   (application). Decisions inside it delegate to domain functions.
5. **It turns HTTP, a job payload or a subscription into a call?** → `routes.ts` or the job
   handler. It parses, resolves context, calls **one** service method and maps the result.
6. **It constructs objects or picks implementations?** → the composition root.

## 3. Rules per tool (summary — details in references)

- **Fastify** ([fastify.md](references/fastify.md)): a route is a thin driving adapter.
  Validate with the contract in `schema`, resolve the request context, one service call, set the status. No SQL, no
  business branching, no `try/catch` that builds error bodies: throw a typed error and let the global error handler map it.
- **Zod** ([zod-contracts.md](references/zod-contracts.md)): contracts are the boundary DTOs, request
  and response alike. Parse once at the edge ("parse, don't validate"). Inner code takes typed values and never re-parses.
- **Drizzle** ([drizzle.md](references/drizzle.md)): only repositories import `drizzle-orm` or the table schema. They return
  rows or domain/DTO types, never query builders. Transactions are opened by a repository method that the service
  asks for by intent (`repo.replaceLines(orderId, lines)`), or by a `withTransaction` port. `tx` never leaks into a service.
- **DI** ([di-container.md](references/di-container.md)): one composition root. Services get narrow
  dependencies through the constructor (a repository plus the ports they use), not the whole container, and never
  build their own repository.
- **Adapters** ([adapters.md](references/adapters.md)): a port used by several modules lives with the shared contracts; a port used
  by one module lives in its `ports.ts`. Hide library complexity behind a facade.
- **Domain packages** in a monorepo stay pure: no database, network or filesystem, and I/O only through injected
  ports. Application code calls them. They never import application code.
- **Jobs / SSE** are driving adapters, like routes. A job handler parses its payload and delegates to one service method.
- **Testing** ([testing.md](references/testing.md)): domain gets plain unit tests (no mocks). Application gets fakes for its
  ports. Repositories get integration tests on a real database. Routes get `app.inject` smoke tests with fake adapters.

## 4. Checklist: adding a module

1. `constants.ts` and `helpers.ts` first: model the pure rules and test them without mocks.
2. `repository.ts`: takes the database client. Every method is tenant-scoped (if the app has tenants) and named after an
   intent (`listOpenForCustomer`, not `select`).
3. `ports.ts` *only if* the service needs a capability that no shared port covers yet.
4. `service.ts`: a constructor with narrow dependencies. No framework, ORM or table-schema imports.
5. `routes.ts`: a plugin that gets the service from the composition root and keeps every handler thin.
6. Register the module where the project registers modules.
7. A new external system? Add the adapter, its wiring, a way to override it in tests, and a test double.
8. Tests on each ring (see testing.md), plus the project's typecheck and lint.

**When not to add ceremony.** A pure CRUD endpoint doesn't need `ports.ts` or a domain file:
route → service → repository is enough. The ring rules still hold. What's optional is the extra
file, not the direction. (NDepend and Cosmic Python both warn against the full pattern on
simple CRUD.)

## 5. Review checklist (flag any of these)

| Red flag | Ring broken | Fix |
|---|---|---|
| The database client, `drizzle-orm` or a table in `routes.ts` | presentation → infrastructure | move the query into the repository and call it through the service |
| `import … from 'fastify'` in a service, helper or repository | inner → outer | pass plain values; keep `req`/`reply` in the route |
| `new XRepository(db)` or `this.container.<anything>` inside a service | service locator / application → infrastructure | constructor-inject the repository and ports |
| A service imports another module's repository | module boundary | inject it from the composition root or call that module's service |
| `process.env` in a module | config leak | read it through the app's config object; only config, adapters and scripts touch env |
| An SDK (`stripe`, `openai`, `@aws-sdk/*`, …) imported outside the adapters | application → concrete detail | add or extend a port and its adapter |
| A helper does I/O, `Date.now()` or random without injection | domain impurity | pass it as an argument |
| A repository returns a query builder or takes a `where` from the caller | leaky abstraction | add an intent-named method |
| A route catches and builds error JSON | duplicate error mapping | throw a typed error and let the global handler map it |
| A test of a service needs a database | missing port | fake the repository and ports |

## 6. Existing deviations

Real codebases break some of these rules, sometimes on purpose. Before you flag old code:

- Check whether the project documents the deviation as accepted (`AGENTS.md`, an ADR, a lint exception). Then leave it alone.
- Don't copy a deviation into new code because a neighbour has it.
- A common one that is usually fine: the app's error type carries an HTTP `statusCode`, while the mapping
  to a response stays in one global handler.
- Once the rules hold, let lint enforce them (`no-restricted-imports`, `eslint-plugin-boundaries` or `dependency-cruiser`).

Worked before/after examples are in [examples.md](examples.md).
