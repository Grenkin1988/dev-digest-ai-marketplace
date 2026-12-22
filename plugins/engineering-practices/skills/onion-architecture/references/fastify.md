# Fastify as the presentation ring

Fastify is a delivery mechanism. Route plugins are **driving adapters**: they translate HTTP
into one application call and translate the result (or a typed error) back into HTTP.

## Rules

1. **One plugin per module** (`modules/<name>/routes.ts`), registered the way the project registers modules (a static
   registry or autoload).
2. **Get the service once per plugin**, at the top of the plugin function, from the composition root.
   Never build one per request.
3. **Handler shape**: `schema` (contract) → resolve the request context (user, tenant) →
   `await service.method(tenantId, …)` → `reply.status(...)` if
   it isn't 200 → return the DTO. If a handler needs an `if` about business state, that `if`
   belongs in the service.
4. **No persistence or SDK calls in routes**: no database client, `drizzle-orm`, table schema,
   repository or adapter imports.
5. **Errors**: throw typed errors (`NotFoundError`, `ConflictError`) from inner rings. One global handler
   (`setErrorHandler`) maps validation errors → 400 or 422, app errors → their status, and anything unknown → a generic 500
   that is logged but not described to the client. Routes don't catch and reshape.
6. **Response schemas** use the same contracts, so serialization enforces the
   boundary shape on the way out, too.
7. **Encapsulation is infrastructure.** Each `register()` makes a child context. Decorators and
   hooks don't leak to parents ("Parent contexts cannot access entities within their descendant
   contexts"). Use `fastify-plugin` only for genuinely app-wide concerns (security headers,
   rate limit, the container decoration). A feature module never wraps itself in `fastify-plugin`.
8. **Fastify types stay out of inner rings.** Services take plain values,
   never `FastifyRequest`. A logger is passed as a minimal interface, not `FastifyBaseLogger`.
9. **Long-running work**: the route returns an id, and the work runs in a job or a service-owned background
   path. SSE endpoints only subscribe to its events.

## Do you need @fastify/awilix?
Not if the project already has a hand-written composition root. Seemann calls this "Pure DI"
and treats it as fully valid. A second container would split the wiring across two places. Consider a library
only when the hand-written one becomes unmanageable.

See `fastify-best-practices` for the API itself (hooks, schemas, plugins, testing with `inject`).
