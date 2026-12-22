# architecture-review

A read-only `architecture-reviewer` agent. It checks a change against your project's architecture: layer boundaries, dependency
direction, file placement, protected paths and import conventions. It runs your lint first, then reads the code, and returns findings
with `file:line`, the broken rule and a concrete fix.

It doesn't review security, bugs, style or tests. Use `/security-review` and `/code-review` for those.

## Installation

```
/plugin marketplace add Grenkin1988/dev-digest-ai-marketplace
/plugin install architecture-review@dev-digest
```

This also installs [engineering-practices](../engineering-practices): the agent works with its `onion-architecture` (backend) and
`frontend-architecture` (frontend) skills.

## How to use it

| Goal | Prompt |
|---|---|
| Review your branch | "Run architecture-review:architecture-reviewer on this branch against main." |
| Review some files | "Run architecture-review:architecture-reviewer on `src/billing/**`." |
| Add rules for this run | "… Do not touch: `src/vendor`. Rule: only `*.store.ts` may query the database." |
| Check your fixes | "Run it again on the files you just changed. Previous findings: A1, A3." |

The agent only reports. To fix something, ask Claude: "Fix A1 and A3".

## Which rules it applies

When two sources disagree, the earlier one wins:

1. rules in your prompt;
2. your project's docs: `AGENTS.md`, `CLAUDE.md`, architecture docs, ADRs;
3. rules your tools enforce, such as lint boundaries;
4. the two skills, and only where your project has that shape.

So the better your docs describe your layers, the better the review. A short section is enough:

```markdown
## Architecture
- `src/modules/<name>/`: `routes.ts` → `service.ts` → `store.ts`. Only stores query the database.
- SDK calls live in `src/clients/`.
- Don't edit `src/generated/`.
```

## What you get

A verdict, a table of findings, what was checked and is clean, and what wasn't checked and why. An example finding:

| ID | Severity | File:line | Rule - source | Evidence | Fix |
|---|---|---|---|---|---|
| A1 | WARNING (blocking) | `src/modules/orders/routes.ts:42` | `route-no-db` - AGENTS.md | `await db.select().from(orders)` | Move the query to `OrderStore.listOpen` and call it through the service |

| Severity | Meaning |
|---|---|
| CRITICAL | A lint error or an edit to a protected path. Always blocking |
| WARNING | A broken project rule or principle that lint doesn't catch. Usually blocking |
| SUGGESTION | A better place for something; breaks no rule |

## Components

| Component | Invocation | Description |
|---|---|---|
| Agent `architecture-reviewer` | `architecture-review:architecture-reviewer` | The reviewer. Sonnet, up to 30 turns, no edit tools |
| Hook `PreToolUse` on `Bash` | automatic | Limits that agent to read-only commands |

Using [sdd-engineering](../sdd-engineering)? Its own `reviewer` already checks architecture during `run-plan`. Use this agent for changes made
outside that workflow, or for a second opinion.

## Configuration, permissions and network

- **Hook.** `hooks/readonly-bash.mjs` runs on every Bash call and needs `node` on your `PATH`. It acts only on this agent
  and never restricts you, the main session or other agents. For the agent it allows read-only git and file commands, and the `lint`,
  `typecheck` and `test` scripts of `pnpm`, `npm` or `yarn`. Everything else is blocked.
- Those scripts are your project's own, so they can do whatever you wrote in them.
- **Reading skill files.** To let the agent open the skills' extra files without a prompt, add the permission rule from
  [engineering-practices](../engineering-practices#configuration-permissions-and-network).
- It contacts no hosts.

## Troubleshooting

| Problem | What to do |
|---|---|
| It asks for a scope | Give a base branch or a file list; the diff against `main` was empty or `main` doesn't exist |
| Lint is under "Not checked" | The project has no `lint` script for `pnpm`, `npm` or `yarn`. Run your linter and paste the output into the prompt |
| A finding contradicts how you work | Describe the rule or the exception in `AGENTS.md` |
| `[readonly-bash] blocked` in the agent's output | Expected: the command wasn't read-only. The agent goes on without it |
