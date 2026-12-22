# Ports and adapters for external systems

Primary (driving) adapters call into the app: routes, job handlers and tests.
Secondary (driven) adapters are called by the app through ports: databases, external APIs, LLMs,
the filesystem and secrets (Cockburn).

## Where things go

Paths follow the example layout in `SKILL.md`; map them to the project's own.

| Piece | Location |
|---|---|
| Port used by several modules or packages | next to the shared contracts, e.g. `src/contracts/ports.ts` (`PaymentGateway`, `LLMProvider`, `SecretsProvider`) |
| Port used by one module only | `modules/<name>/ports.ts` |
| Facade over several libraries | an interface in the module and a service implementing it. Callers never import the libraries. |
| Implementation | `src/adapters/<system>/<impl>.ts`, e.g. `adapters/payments/stripe.ts` |
| Wiring | the composition root (lazy when creation is expensive), with a way to override it in tests |
| Test double | one shared fake per port, e.g. `src/adapters/fakes.ts` |

## Rules

1. **Ports speak the domain's language**: contract types and plain values, never SDK types
   (a Stripe `Charge`, an OpenAI message object).
2. **Adapters translate and parse**: map SDK responses to contract types, and parse untrusted
   external payloads with a schema before returning them.
3. **Secrets come from one place** (a secrets port or the config object). Adapters get a
   `getToken`-style callback or the value itself, and it never goes into URLs or logs.
4. **Degrade, don't throw, when a capability is optional**: return an empty result plus
   `degraded: true` so callers fall back. Use this for enrichment features only.
5. **Every new adapter ships with a fake** that tests can inject, so the
   app can run "without either a UI or a database" in tests.
6. **Selection logic** (which provider to use) lives in the composition root or a factory in the adapters,
   not in services.
