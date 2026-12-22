# Examples — good vs bad insights

The test: **"if it would be obvious to anyone reading the code — don't write it."**
An entry must be actionable "cold": the next agent reads it and KNOWS what to do, without digging.

## Vague vs useful

| ❌ Bad (noise) | ✅ Good (lesson) |
|---|---|
| "Promises can be tricky" | "`Promise.all()` in the ingest pipeline times out after ~30 items — in this module use `Promise.allSettled()` in batches of 10" |
| "be careful with async" | "checkout-flow state always goes through Zustand (`cartStore.ts`) because 3 components share the cart; local state does not work here" |

What makes the right column work: a concrete place, a concrete symptom, a concrete action, and the reason.

## One example per section (format illustrations from an imaginary shop — not real findings)

```
## What Works
- **2026-11-20** — To reproduce a checkout without the payment provider, seed the order fixture and call the service directly → skips the redirect entirely. Evidence: `services/api/src/orders/service.ts:42` (placeOrder).

## What Doesn't Work
- **2026-11-20** — Mocking the payment client at module level breaks the retry wrapper (it captures the real client at import) → inject the client via the factory instead. Evidence: `packages/payments/src/client.ts:18` (createClient).

## Codebase Patterns
- **2026-11-20** — Webhook events are deduplicated by (provider, eventId) before persisting, so re-deliveries are idempotent → never insert events directly, go through the repository helper. Evidence: `services/api/src/webhooks/repository.ts:77` (upsertEvents).

## Tool & Library Notes
- **2026-11-20** — Drizzle `onConflictDoUpdate` needs the target columns to match a unique index exactly, else Postgres errors at runtime, not at type-check → add the index first. Evidence: `services/api/src/db/schema.ts:120` (webhookEvents).

## Recurring Errors & Fixes
- **2026-11-20** — `ERR_MODULE_NOT_FOUND` after adding a file → a relative import is missing the `.js` extension. Evidence: `services/api/src/modules/index.ts:3`.

## Session Notes
### 2026-11-20
- Added a size guard to the import; large files are now split before parsing.
- Decided to keep splitting in the import package, not the API (the API stays transport-only).

## Open Questions
- **2026-11-20** — Unclear whether search re-indexes on a price change or only on new products; observed a stale index once, not reproduced. Evidence: `services/api/src/search/service.ts:64` (reindex).
```

## Never write

- Generic best practices ("write tests", "handle errors", "use TypeScript strictly").
- Chat replays or step-by-step narratives of what happened — extract the lesson, not the story.
- Things already stated in `README.md`, any `AGENTS.md`, `docs/` or `specs/` (e.g. "relative imports carry `.js`" as a bare rule — only write it if you add a non-obvious symptom/fix).
- Line numbers alone as the only anchor — always add the symbol name; lines drift.
- Unverified guesses stated as fact — those go to **Open Questions**.
- Secrets, tokens, credentials, personal data, customer content.
