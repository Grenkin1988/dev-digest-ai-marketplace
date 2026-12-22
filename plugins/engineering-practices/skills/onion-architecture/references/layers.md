# Layers: rationale and edge cases

## Why rings and not "layers"

A classic layered app has UI → business → data, so the business layer depends on the
database. Onion flips the bottom edge. The core declares what it needs (a repository
interface, a `PaymentGateway`), and infrastructure implements it. Palermo puts repository
*interfaces* in the core and their implementations outside it. Martin's Dependency Rule says the
same thing in general form: "source code dependencies can only point inwards". Cockburn's test
for it: the app should run with mock adapters, "without either a UI or a database".

## Ring contents

### Domain (core)
- Pure functions and types: validation, parsing, mapping, calculations, literals (`constants.ts`).
- Impure inputs come in as arguments: a `RateLookup` function instead of an import of the rates client.
- Throws the app's typed errors for rule violations. A pure error module counts as domain.
- Contract types are the domain/DTO vocabulary. Import types only.

### Application
- Use cases: load via ports → apply domain rules → persist via ports → call out via ports →
  emit events or enqueue jobs.
- Owns the use-case boundary: which repository methods form one unit of work, and what
  happens when an adapter fails.
- `ports.ts` holds module-local interfaces. Following Graça, the interfaces a use case needs
  belong to the application ring, not the domain.

### Infrastructure (driven adapters)
- Repositories and adapters (SDKs, git, filesystem, secrets, search engines).
- Implements a port and translates library types into domain/contract types before returning.

### Presentation (driving adapters)
- Route plugins, job handlers, SSE endpoints and CLI commands. They turn an external trigger
  into one application call.

### Composition root
- The container, the app factory and the module registry. Seemann: compose the graph in one place close to the entry point. Only
  the composition root references the container.

## Edge cases

- **A shared `platform/` or `core/` folder** is usually mixed. Error types and other pure parts work like a
  shared kernel. The container is the composition root. Job runners, event buses and
  loggers are infrastructure, which services may use through their public method
  surface: treat `jobs.enqueue` and `bus.emit` as ports. Don't add database
  calls next to them.
- **Type-only imports** (`import type`) from an outer ring are erased at runtime, but they
  still couple the design. Don't add new ones.
- **Shared contracts** (schemas and port interfaces used by server and client) are the shared kernel. They sit at the
  very center, so they must never import from the server or the client. Changing them affects every
  consumer: check them all.
- **Domain packages** in a monorepo: the application ring calls them and passes in the ports they need. They
  import only the shared contracts.
- **Cross-module use**: modules don't deep-import each other's repositories. The composition root wires shared
  data access, and shared capabilities are exposed as facades.
