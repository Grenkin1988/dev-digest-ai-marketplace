# sdd-engineering

Spec Driven Development for Claude Code. You agree on **what** to build in a spec, on **how** in a plan, and only then agents write
tests and code, which another agent reviews against the spec. Nothing gets built from an unapproved spec or plan.

## Installation

```
/plugin marketplace add Grenkin1988/dev-digest-ai-marketplace
/plugin install sdd-engineering@dev-digest
```

This installs three more plugins from the same marketplace:

| Dependency | Why it is needed |
|---|---|
| [engineering-practices](../engineering-practices) | The coding skills that the planner, implementer and reviewer share |
| [research-tools](../research-tools) | `researcher`, which `spec-creator` calls for external facts |
| [architecture-review](../architecture-review) | A separate architecture check on demand; `run-plan` doesn't start it |

You need a git repository and `node` 20 or newer on your `PATH`.

## When to use it

| Situation | Use |
|---|---|
| New behaviour that touches several files or packages | The whole workflow |
| New behaviour in one or two files | Spec and plan, then choose `single-agent` execution |
| Refactoring with no new behaviour | Start at `implementation-planner`; it can plan without a spec |
| A small fix | Just ask Claude |
| You only want a spec, a plan audit or package docs | Call that agent on its own |

## How it works

```
feature request
   │
   ▼
spec-creator: analysis ──► questions for you ──► spec-creator: write ──► SPEC-NN (draft)
   │
   ▼
■ YOU APPROVE THE SPEC
   │
   ▼
implementation-planner: review ──► questions for you ──► implementation-planner: plan ──► plan (draft)
   │
   ▼
plan-verifier: plan-audit ──► gaps go back to the planner or the spec (at most 2 re-plans)
   │
   ▼
■ YOU APPROVE THE PLAN
   │
   ▼
/sdd-engineering:run-plan
   ├─ implementer, one per lane: tests from the criteria → see them fail → code → self-review
   ├─ verify: lint, typecheck, tests → .verify/summary.md
   ├─ reviewer, one per lane: criteria, tests, scope, architecture
   ├─ fix rounds: implementer → verify → reviewer (at most 2)
   └─ spec marked implemented, with a map from criteria to code
   │
   ▼
/security-review, your own PR checks, and /sdd-engineering:workflow-retro
```

The main Claude session passes files between agents and asks you the questions. Only you approve, and at every cap the
run stops and shows you what is open.

## Components

| Component | Invocation | Takes | Returns | May write |
|---|---|---|---|---|
| Agent `spec-creator` | `sdd-engineering:spec-creator` | Feature description, mockups; mode `analysis`, `write` or `revise` | Gaps and questions, then a spec with EARS acceptance criteria | Spec and its index row |
| Agent `implementation-planner` | `sdd-engineering:implementation-planner` | Approved spec; mode `review` or `plan` | Requirements review, then a plan with steps, lanes and tests | Nothing |
| Agent `plan-verifier` | `sdd-engineering:plan-verifier` | Plan and spec; mode `plan-audit` or `final` | Item-by-item audit | Nothing |
| Agent `implementer` | `sdd-engineering:implementer` | Approved plan, its lane | Implementation report | Code and tests in the plan's scope |
| Agent `reviewer` | `sdd-engineering:reviewer` | Plan, spec, diff, verify summary | Findings, map from criteria to code | Nothing |
| Agent `doc-writer` | `sdd-engineering:doc-writer` | Plan or sources, target package | Documentation report | Package docs, index rows |
| Skill `run-plan` | `/sdd-engineering:run-plan <spec> [--plan <path>] [--design <path> ...] [extra requirements]` | Approved spec and plan | Finished change and a summary | Spec and plan status, `.verify/` |
| Skill `workflow-retro` | `/sdd-engineering:workflow-retro [deep] [label:<slug>]` | A finished run | Costs, problems, recommendations | A row in `docs/retros/ledger.md` |
| Hook `PreToolUse` on `Bash` | automatic | | Limits `plan-verifier` and `reviewer` to read-only commands | |

`spec-creator` and `implementation-planner` run on Opus, the others on Sonnet.

Three more skills, `workflow-rules`, `skill-routing` and `test-rules`, hold rules the agents share. They are loaded
by the agents and don't appear in the `/` menu.

## Example: from request to retro

1. **Start the spec.**
   > Use sdd-engineering:spec-creator in analysis mode: users should be able to label invoices and filter by label.

   Claude shows you gaps, corner cases and questions. Answer by id: `Q1: b, Q2: max 20 labels, UX1: yes`.
2. **Write it.**
   > Run spec-creator in write mode with these answers.

   You get `specs/SPEC-01-invoice-labels.md`. Read it, then say: `I approve SPEC-01`.
3. **Plan it.**
   > Run sdd-engineering:implementation-planner in review mode for SPEC-01.

   Answer its questions and choose the execution mode. `multi-agent` is for `run-plan`; with `single-agent` the main session
   does the steps itself, which is cheaper for a small change.
   > Run it in plan mode with my answers, save the plan, and audit it with plan-verifier.

   Read the plan and the audit, then say: `I approve the plan`.
4. **Execute it.**
   ```
   /sdd-engineering:run-plan specs/SPEC-01-invoice-labels.md
   ```
   Claude prints one line per step and asks you about non-blocking findings.
5. **Finish.** Run `/security-review`, then your usual PR checks. Nothing is committed unless you ask.
6. **Look back.**
   ```
   /sdd-engineering:workflow-retro deep label:invoice-labels
   ```

### Using one agent on its own

| Goal | Prompt |
|---|---|
| Find gaps in an idea | "Run sdd-engineering:spec-creator in analysis mode: …" |
| Change an existing draft spec | "Run sdd-engineering:spec-creator in revise mode for SPEC-01: Q1 is decided, null means no limit." |
| Check a finished change against its plan | "Run sdd-engineering:plan-verifier in final mode for docs/plans/<file>.md." |
| Document a package | "Run sdd-engineering:doc-writer for `services/api`, source: `src/modules/orders`." |

## What it leaves in your repository

```
specs/            SPEC-NN-<slug>.md and README.md, the index with statuses
docs/plans/       YYYY-MM-DD-<slug>.md and README.md, the index with statuses
docs/retros/      ledger.md, one row per retrospective
.verify/          logs and summary.md of the last checks (ignored by git)
```

A spec goes `draft` → `approved` → `implemented`. A plan goes `draft` → `approved` → `done`, `partial` or `blocked`. Commit both: they
explain later why the code is the way it is.

## Project profile

`.claude/sdd-profile.md` tells the agents about your project: packages, commands, folders, do-not-touch paths, architecture rules.
It is optional. Without it they use `AGENTS.md`/`CLAUDE.md`, the `lint`, `typecheck` and `test` scripts of every
`package.json`, and these folders: `specs/`, `docs/plans/`, `docs/retros/`.

Write one when your project isn't a Node project, has a build or end-to-end tests to run, or has paths that must not be edited.
Start from the [template](skills/run-plan/references/project-profile.md).

To check the setup without running anything, ask Claude to run the verify script with `--full --dry-run`.

## Configuration, permissions and network

- **Commands.** `run-plan` runs the check and install commands from your profile or `package.json` with your permissions.
  Review changes to `.claude/sdd-profile.md` as you review code.
- **Files.** Logs go to `.verify/`, which ignores itself in git.
- **Hook.** `hooks/readonly-bash.mjs` runs on every Bash call. It acts only on `plan-verifier` and `reviewer`, and never restricts
  you, the main session or other agents. The other agents' limits are instructions, not a technical guard.
- **Reading skill files.** Claude Code asks before an agent reads the extra files of a skill. To allow it for all plugins of this
  marketplace, see [engineering-practices](../engineering-practices#configuration-permissions-and-network).
- **Python 3** is needed only for `workflow-retro deep`, which reads this session's logs under `~/.claude/projects/`.
- **Network.** The plugin contacts no hosts itself. `researcher` searches the web, and install commands use your package registry.

## Limits

- The workflow costs many agent runs. For a one-file fix, just ask Claude.
- The coding skills are about TypeScript, React, Next.js, Fastify, Drizzle and Postgres. With another stack the workflow still
  runs, but the agents have only your project docs and their general knowledge.
- The agents can't talk to you directly. Their questions reach you through the main session.

## Troubleshooting

| Problem | What to do |
|---|---|
| `run-plan` says the spec or plan is not approved | The status must be `approved` in the file **and** in its row in the folder's `README.md` |
| `no packages with checks found` | Add a `Verify` block to `.claude/sdd-profile.md` |
| `no real node_modules in: …` | Run the verify script with `--bootstrap`, or install the dependencies yourself |
| A check is shown as `SKIP` | Something uses the port in `skipIfPortOpen`. Stop it and run again |
| The reviewer reports `V0 — verify summary stale` | The code changed after the last verify. Run the full verify again |
| The plugin shows `failed to load` | A dependency is missing or outside its version range: run `/plugin marketplace update dev-digest`, then `/reload-plugins` |
