# Drizzle in the infrastructure ring

A repository is "a collection-like interface" between the domain and data mapping (Fowler). It
is the only code that knows Drizzle and the table layout. With another ORM or plain SQL the rules are the same.

## Rules

1. **Only repositories import `drizzle-orm` and the table schema.** A module's tables are touched only
   by its own repository. Big modules split it into `repository/*.repo.ts` behind one facade.
2. **The constructor takes the database client.** The composition root builds the repository. Services don't.
3. **Intent-named methods.** In a multi-tenant app each one is scoped by the tenant id:
   `getById(tenantId, id)`, `findByEmail(...)`. Don't accept a raw `where`/`SQL` fragment
   from callers, and don't return a query builder.
4. **Return types**: `$inferSelect` row types (e.g. `OrderRow`) may cross into the application
   ring, because they are plain data. Mapping to the contract DTO happens before the route
   (helper or repository). Table objects never leave the repository.
5. **Transactions** (`db.transaction(async (tx) => …)`) are a unit-of-work decision:
   - If the atomic step is one intent (e.g. "replace an order's lines"), make it **one repository method** that opens the
     transaction inside.
   - If a use case needs several repositories to commit together, add a
     `withTransaction<T>(fn: (repos) => Promise<T>)` method on a repository/port that builds
     tx-bound repository instances. The service decides *what* is atomic. Drizzle decides *how*.
   - `tx` must never appear in a service signature.
   Drizzle's docs only cover the API ("embed business logic to the transaction and rollback"),
   so the layering is this skill's convention.
6. **Pure aggregation** over fetched rows belongs in the domain, and the repository just loads the rows.
7. **Migrations** are generated with the project's own command and never edited after they were applied.
   Schema changes go in the table schema.

See `drizzle-orm-patterns` for query syntax and `postgresql-table-design` for schema design.
