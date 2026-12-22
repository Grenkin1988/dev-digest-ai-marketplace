---
name: run-plan
description: "Executes an approved, audited multi-agent plan of the sdd-engineering workflow: implementer per lane writes tests from the acceptance criteria, then code, then self-reviews → main session runs the full verify → one read-only reviewer per lane (criteria, tests, scope, architecture) → implementer fix rounds → main session marks the spec implemented. Writing the spec and the plan is NOT part of it."
disable-model-invocation: true
argument-hint: "<spec-path> [--plan <plan-path>] [--design <path> ...] [extra requirements text]"
---

# Run plan

Arguments: `$ARGUMENTS`

You are the main session. You orchestrate; the subagents do the work. Pass **file paths**
between agents, not file dumps.

First invoke the skill `sdd-engineering:workflow-rules`: it defines the project profile, folders
and statuses, step ownership, and *Fix rounds and caps*. Read `.claude/sdd-profile.md` if it
exists. Paths below use the default folders.

| Name used below | What to start or run |
|-----------------|----------------------|
| `implementer`, `reviewer`, `doc-writer` | Agent tool, `sdd-engineering:implementer`, `sdd-engineering:reviewer`, `sdd-engineering:doc-writer` (never a project agent with the same short name) |
| **verify** | `node "${CLAUDE_PLUGIN_ROOT}/skills/run-plan/scripts/verify.mjs"` from the repository root |

## 0. Parse and check (stop on any failure, tell the user why)

1. **Spec**: the first argument. It must exist and be `approved`, in the file and in its index row.
2. **Plan**: `--plan <path>` if given; otherwise the one plan in `docs/plans/` whose `Spec:`
   line names this spec. None or several → stop and ask. It must be `approved` in the file and in its
   index row, with `Execution mode: multi-agent`. A `single-agent` plan is executed by the main
   session itself, not by this command. A small change that has a plan with `Spec: none` is
   started with `--plan` and no spec path.
3. **Designs**: every `--design <path>` (mockups, screenshots); check each exists.
4. **Extra requirements**: all remaining text. Empty is fine.
5. **Lanes**: one package per lane, no file in two lanes. If the check fails or there is no
   *Lanes* table, run one implementer for all steps and say why.

Then prepare the checkout:

- Run **verify** with `--bootstrap` once. It installs each package's dependencies where they are missing
  or are a link to another checkout, and does nothing when all are in place. If it fails, stop
  and show the `.verify/<package>-install.log` it names. Without this, lanes in a fresh worktree lose many turns
  on installs. Tell implementers in their brief that dependencies are installed.
- Run **verify** with `--full --dry-run` and check that the commands are the project's real ones. If the
  packages or commands are wrong or missing, stop and offer to write the profile from
  `${CLAUDE_PLUGIN_ROOT}/skills/run-plan/references/project-profile.md`.
- Record the start commit: `git rev-parse HEAD` (the diff base for the reviewer). If the tree has
  uncommitted changes that aren't the spec, the plan or their index rows, ask the user before
  going on: the reviewers would see them as part of this change.

Print one line: spec, plan, base, lanes, designs, extra requirements (short), then start.

## 1. Pipeline

**Brief every agent with paths, not content**, and name what to read. Each file an agent reads stays
in its context and is re-sent on every later turn, so reading is the main cost of a run. Give
designs and extra requirements to every agent they concern.

**Implementer brief (per lane), always in this shape:**

```
Lane: <id> — execute only steps <N, M>; <other steps> run in another lane.
Plan: docs/plans/<file>.md — read only: steps <N, M> (full text), Constraints,
  Skills for implementer, and these Tests rows: <T…>. Do not read the rest of the plan.
Spec: <path> — read only AC <ids> (and the Edge cases they name).
Files to edit (from the steps): <path>, <path>, …
Files to read, as ranges (from the plan's path:NN citations, about ±40 lines):
  <path:NN>, <path:NN>, …
Line endings: <CRLF / LF per file to edit, from `git ls-files --eol`>
Verify command (quick mode, your packages only): <verify> <package>
Dependencies are installed; the project's commands work as they are.
Other lanes (do not touch their files): <lane → files>
Batch your work: several edits per turn, one focused test run per step, no re-reads
of a file you already have unless it changed.
```

Build the file lists from the steps and their `path:NN` citations before starting the lane;
don't make the implementer discover them from *Scope*. For the line endings, run
`git ls-files --eol <files to edit>` once for all lanes and use each file's `w/` value (the working
copy). The `i/` value doesn't help: on a Windows checkout a file stored as LF can be CRLF on disk.

**Reviewer brief (per lane), always in this shape.** One reviewer for a whole multi-lane diff reads
too little of it. Start one `reviewer` per lane, **in the same message**, each scoped to its lane:

```
Lane: <id> (<package>) — review only this lane; the other lanes have their own reviewer.
Plan: docs/plans/<file>.md — read only: steps <N, M>, Constraints, the Tests rows of this
  lane, Scope rows of this lane.
Spec: <path> — read only AC <ids covered by this lane's steps> and their Edge cases.
Diff base: <sha>. Lane files (from Scope): <path>, <path>, …
Must read in full (the core of the lane; an AC is `met` only after you read its code):
  <the lane's main files: services, repositories, hooks, components> …
Evidence: .verify/summary.md (+ the Failing tests lines of this lane's package, if any).
Reports: <scratchpad file> (this lane's section, plus cross-lane notes).
Cross-lane: list contract or API mismatches you see with another lane as findings
  of kind `code` naming both files; do not review the other lane's files otherwise.
```

A one-lane plan still gets one reviewer, with the "Must read in full" line. Merge the lane reports
before routing: findings keep their lane prefix (`L1-R1`, `L2-R1`), and the AC maps are joined into one.

| # | Who | Input | Next |
|---|-----|-------|------|
| 1 | `implementer` per lane. Start every lane whose *Starts after* is done in one message; start a dependent lane when its prerequisite finishes | the implementer brief | any `blocked` → stop, show the report |
| 1b | main session | steps owned by `main session` or `user`, at the point the plan places them. `user`: show the exact command or diff, wait, check the result | — |
| 2 | main session | **verify** `--full` (add `--e2e` only if the plan adds or changes an e2e flow and its services are up) | read only the printed summary, never the logs |
| 3 | `reviewer` per lane (parallel, one message) | the reviewer brief, with the Implementation Reports condensed into one scratchpad file. If the summary has failures, paste its *Failing tests* lines (exact names, never just a count) into the brief of the lane that owns the package | blocking `code`/`test`/`scope` → **3a**; non-blocking only → **3b**; `plan`/`spec`/`env`/`verify` → stop and ask the user; clean → 4 |
| 3a | `implementer` fix round | the Review Report's finding ids (blocking, plus any the user picked in 3b), the exact failing test names, and the files each finding cites. **Resume** the lane's implementer with SendMessage when it finished less than ~5 minutes ago (its context is still cached); otherwise start one fresh implementer for all findings | **verify** in quick mode with `--base <start commit>` → re-run only the reviewer of each lane the fix touched (resume it when it is still cached), with the fix file list and the previous ids |
| 3b | **ask the user** | the non-blocking findings | "fix now" → 3a with those ids; "leave open" → 4, listed in the summary |
| 4 | main session | the reviewers' *AC map for the spec*, joined into one table | set the spec `Status: implemented`, add or update its *Implementation* section with the map, update the Status cells of its index rows. If the plan's Scope lists package docs, run `doc-writer` for those docs only |

**Before step 4** the last verify must be a `--full` one without failures: after a fix round, run it
again. Mention any skipped check to the user; it is not a pass.

**Caps:** 2 fix rounds (3a). At the cap, or if the implementer says a fix needs a re-plan (another
package, a contract or a migration), stop and show the open findings. Never loop silently, never
skip a step, never fix code yourself (only the plan's `main session` steps).

After each step print one short line: step, verdict, round `n/2`.

## 2. Finish

1. Set the plan's `Status:` to `done`, `partial` or `blocked` and update its index row.
2. Summary for the user: per-step verdicts, fix rounds used, files changed, findings left open,
   skipped checks, insights, agent starts (count every Agent call and resume).
3. Remind: run `/sdd-engineering:workflow-retro deep label:<slug>` to log the run, then
   `/security-review` before opening a PR. If the project has its own pre-PR skill or command, name it
   too. Do not commit unless the user asks.
