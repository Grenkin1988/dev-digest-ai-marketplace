# Zod contracts at the boundary

## Rules

1. **Contracts live in one shared place** (`src/contracts/`, or a package shared with the client) and are the request *and* response
   schemas of every route (with Fastify: `fastify-type-provider-zod`). They are the DTO vocabulary of the
   whole system, so they sit in the center (shared kernel). A contract change has to reach every
   consumer in the same change. If a project keeps copies, update all of them.
2. **Parse, don't validate** (Alexis King). Parse untrusted input once, at the outermost edge,
   into a precise type. Everything inward takes that type and never re-checks it. The edges
   are: route `schema` (HTTP), the job handler (the payload is read back from storage, so treat
   it as untrusted, because stored jobs may predate a schema change), and
   adapters (LLM and API responses are parsed into contract types before they are returned).
   Give every job payload a Zod schema and parse it on the first line of the handler.
3. **No "shotgun parsing"**: no `Schema.parse` scattered through services or helpers on data
   that a boundary already parsed.
4. **Input schemas used only by routes** (`IdParams`, paging) stay in presentation: a shared route-schema file or the module's
   `routes.ts`.
5. **Mapping direction**: row → contract mapping is the repository's or a pure helper's job. Routes never reshape rows.
6. **Domain invariants that Zod can't express** (cross-field rules, state transitions) are
   domain functions that throw typed errors, not `.superRefine` buried in a contract that the
   client also ships.

See the `zod` skill for schema syntax and `safeParse` and error handling.
