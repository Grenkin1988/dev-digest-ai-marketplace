# SDD-PLUGINS-SPEC: Spec Driven Development plugins

> Status: **approved, implemented as 1.0.0**, 2026-12-22.
> Source of truth: the DevDigest repository (`.claude/agents`, `.claude/skills`, `.claude/hooks`, `scripts/verify.sh`)
> and its pipeline `sdd-run-lite`. Where another outline of this work differs, the source wins.

## 1. Goal and scope

Release the DevDigest Spec Driven Development (SDD) workflow as four plugins: one workflow plugin that supports
**everything `sdd-run-lite` uses**, and three reusable plugins it depends on.

**Not carried over:** product specs, plans and retro ledgers; secrets and `settings*.json`; caches and generated output
(`.verify/`, `unit-testing-workspace/`, `unit-testing/evals/results/`).

## 2. Plugins and dependencies

```
sdd-engineering ──^1.0.0──▶ engineering-practices ◀──^1.0.0── architecture-review
       ├──────────^1.0.0──▶ architecture-review
       └──────────^1.0.0──▶ research-tools
```

| Plugin | Ships | Depends on |
|---|---|---|
| `engineering-practices` | 14 skills (section 4) | none |
| `research-tools` | agent `researcher` | none |
| `architecture-review` | agent `architecture-reviewer`, read-only Bash hook | `engineering-practices` |
| `sdd-engineering` | agents `spec-creator`, `implementation-planner`, `plan-verifier`, `implementer`, `reviewer`, `doc-writer`; skills `run-plan`, `workflow-retro`; read-only Bash hook | all three |

`architecture-review` needs its own dependency because its agent preloads `onion-architecture` and
`frontend-architecture`. Installing `sdd-engineering@dev-digest` installs the other three automatically.

```json
"dependencies": [
  { "name": "engineering-practices", "version": "^1.0.0" },
  { "name": "research-tools", "version": "^1.0.0" },
  { "name": "architecture-review", "version": "^1.0.0" }
]
```

### Layout

Every plugin also has `.claude-plugin/plugin.json`, `README.md` and `CHANGELOG.md`.

```
plugins/
  engineering-practices/  skills/<14 skills>/   THIRD_PARTY_NOTICES.md
  research-tools/         agents/researcher.md
  architecture-review/    agents/architecture-reviewer.md
                          hooks/{hooks.json,readonly-bash.mjs}
  sdd-engineering/        agents/{spec-creator,implementation-planner,plan-verifier,
                                  implementer,reviewer,doc-writer}.md
                          skills/run-plan/{SKILL.md,scripts/verify.mjs,references/project-profile.md}
                          skills/workflow-retro/   (as in the source)
                          skills/{workflow-rules,skill-routing,test-rules}/SKILL.md   (internal)
                          hooks/{hooks.json,readonly-bash.mjs}
```

## 3. What `sdd-run-lite` uses, and where it goes

| Used by the source pipeline | Role | In the plugins |
|---|---|---|
| `spec-creator`, `implementation-planner`, `plan-verifier` (plan-audit) | Produce the approved spec and plan before the run | `sdd-engineering` agents |
| `implementer` with `Pipeline: lite` | Tests from criteria, then code, then self-review; fix rounds | `sdd-engineering` agent |
| `reviewer` | The one read-only review: criteria, tests, scope, architecture | `sdd-engineering` agent |
| `doc-writer` | Package docs, only when the plan's Scope has them | `sdd-engineering` agent |
| `researcher` | Called by `spec-creator` | `research-tools` agent |
| Skills preloaded or loaded by these agents | Coding rules | `engineering-practices` |
| `scripts/verify.sh` | Bootstrap, checks, `.verify/summary.md` | `run-plan/scripts/verify.mjs` |
| `/sdd-run`: argument checks, lean briefs, lane rules, steps owned by the user | `sdd-run-lite` points to them | Written out in `run-plan` |
| `.claude/agents/README.md`: step ownership, fix rounds and caps | Rules shared by the agents | internal skill `workflow-rules` |
| `test-writer.md`: *Test rules* and "never weaken a test" | Read by the lite implementer | internal skill `test-rules` |
| `implementer.md` *Catalog* and `pr-self-review`'s `skill-routing.md` | Map files to skills | internal skill `skill-routing` |
| `readonly-bash.mjs` | Guards `plan-verifier` and `reviewer` | `hooks/` |
| `workflow-retro` | Logs the run | `sdd-engineering` skill |

**`architecture-reviewer` is not a step of `run-plan`.** In `sdd-run-lite`, `reviewer` covers architecture. The agent ships in
its own plugin for a separate architecture check of any diff. It stays a dependency so the full toolset arrives with one install.
`plan-verifier` keeps its `final` mode for the same kind of on-demand use.

Not shipped:

- `sdd-run` and `test-writer`: they belong to the heavier pipeline. The rules lite takes from them are kept, as above.
- `pr-self-review`: the pipeline only reminds the user to run it, and its scripts are the DevDigest PR gate. `run-plan`
  reminds about it only if the project has such a skill, and always about the built-in `/security-review`.

## 4. Skills

All 14 skills come from the source, work in any project, and each lives in one plugin only:

`onion-architecture`, `frontend-architecture`, `typescript-expert`, `zod`, `security`, `react-best-practices`,
`next-best-practices`, `react-testing-library`, `unit-testing`, `fastify-best-practices`, `drizzle-orm-patterns`,
`postgresql-table-design`, `mermaid-diagram`, `engineering-insights`.

- Agents refer to them by scoped name, for example `engineering-practices:zod`.
- Four of them contained DevDigest paths or conventions and were generalised: `onion-architecture`, `frontend-architecture`,
  `unit-testing` (with its evals) and `engineering-insights`. The rules stay; the examples are neutral and the project profile
  `frontend-architecture/references/devdigest.md` is not shipped. The project's own `AGENTS.md`/`CLAUDE.md` and profile win.
- `engineering-insights` adds to an existing `INSIGHTS.md` only, and asks before creating the first one.
- `engineering-insights` must stay invocable by the model, because `implementer` preloads it.
- `workflow-retro` goes to `sdd-engineering` with these edits: neutral examples; the script path becomes `${CLAUDE_PLUGIN_ROOT}/...`, since the old
  path does not exist after install, and `disable-model-invocation: true` is added, which
  [SECURITY.md](SECURITY.md) requires and which matches its own "manual only" rule.

**Licences.** `THIRD_PARTY_NOTICES.md` lists the origin and licence of every copied skill. GitHub reports MIT for the
upstream repositories of `typescript-expert`, `zod`, `fastify-best-practices`, `drizzle-orm-patterns` and `postgresql-table-design`.
`next-best-practices` (from `vercel-labs/next-skills`) stays in the plugin without a notice, by the owner's decision. The rest
falls under DevDigest's MIT licence and keeps its copyright notice.

## 5. How the workflow runs

| Step | Who | Result |
|---|---|---|
| 1. Analyse | `spec-creator` (analysis); may call `researcher` | Gaps and questions for the user |
| 2. Specify | `spec-creator` (write, revise) | `SPEC-NN-<slug>.md` with EARS criteria, `draft` |
| **Gate** | **user** | Spec `approved` |
| 3. Plan | `implementation-planner` (review, then plan) | `docs/plans/YYYY-MM-DD-<slug>.md`, `draft` |
| 4. Audit | `plan-verifier` (plan-audit) | Plan gaps go to the planner (at most 2 re-plans), spec gaps to `spec-creator` |
| **Gate** | **user** | Plan `approved` |
| 5. Execute | user runs `/sdd-engineering:run-plan` | See below |
| 6. Look back | user runs `/sdd-engineering:workflow-retro deep` | Report and a row in `docs/retros/ledger.md` |

### `run-plan`

`run-plan` **is** `sdd-run-lite`, renamed because it is the only pipeline here (`workflow-retro` already calls it that).
It keeps the arguments `<spec-path> [--plan <path>] [--design <path> ...] [extra requirements]`, the fixed brief shapes and the caps.

| # | Who | What |
|---|---|---|
| 0 | main session | Stop unless spec and plan are `approved` and the mode is `multi-agent`. Bootstrap dependencies. Record the base commit |
| 1 | `implementer` per lane, parallel where lanes allow | Tests from the criteria, seen failing, then code, then self-review |
| 1b | main session or user | Steps the plan assigns to them: e2e flows, dependencies, migrations |
| 2 | main session | Full verify; reads only the summary, never the logs |
| 3 | `reviewer` per lane, in parallel | Findings by kind, and the map from criteria to code |
| 3a | `implementer` fix round | Blocking `code`, `test` and `scope` findings; then quick verify and only the affected reviewers. At most 2 rounds |
| 3b | user | Decides on non-blocking findings: fix now or leave open |
| 4 | main session | Marks the spec `implemented` with the map; starts `doc-writer` only if the plan's Scope has package docs |

`plan`, `spec`, `env` and `verify` findings stop the run and go to the user. At a cap the run stops and shows what is open. The main
session never fixes code itself and never commits unless asked.

### `verify.mjs`

A Node port of `scripts/verify.sh`, so it also runs without Bash. It takes packages and commands from the project profile instead of a
fixed list, and keeps these behaviours:

- modes `--bootstrap`, `--full`, `--e2e`, `--dry-run`, `--base <ref>`, named packages, and quick mode for changed packages;
- stops with exit code 2 when dependencies are missing or `node_modules` is a link;
- full logs in `.verify/`; the summary holds the mode, HEAD, one row per check, failing test names and first errors. The reviewer uses
  HEAD to detect a stale summary;
- a skipped check is shown as skipped, never as passed.

## 6. Making the workflow project-independent

This applies to every agent, skill and script. `check-marketplace.mjs` rejects known project names and personal home folders in
plugin files, except in `THIRD_PARTY_NOTICES.md`.

**Project profile.** Facts now hard-coded in the agents move to an optional file in the user's repository,
`.claude/sdd-profile.md`: packages, lint/typecheck/test/build/e2e commands, do-not-touch paths, folders for specs, plans and
retros, and extra architecture rules. The template is
`skills/run-plan/references/project-profile.md`; its `Verify` block is JSON, which `verify.mjs` reads.

- Without a profile, agents use `AGENTS.md`/`CLAUDE.md`, manifests and default folders, and state what they assumed.
- `researcher` and `architecture-reviewer` do not know about the profile, so they stay reusable. They read the project's own
  docs and take other facts from the brief.

**Read-only guard.** Plugin agents ignore `hooks` in their frontmatter, so copying the agents as they are would silently
remove the Bash guard. It moves to `hooks/hooks.json`:

- A plugin hook fires for every Bash call in the session, so the script checks `agent_type` and only restricts the agents
  named in its arguments: `plan-verifier` and `reviewer` in one plugin, `architecture-reviewer` in the other. It must never
  block the main session or other agents, even on bad input.
- Both plugins ship an identical `readonly-bash.mjs`, because plugins cannot share files. CI checks that the copies match.
- `researcher` has no write tools, but its Bash is read-only by prompt only, as in the source. Its README says so.

## 7. Versions and releases

- All four plugins start at **1.0.0**, because `^1.0.0` does not match `0.x`. This is an exception to the `0.1.0` rule in
  [RELEASES.md](RELEASES.md).
- Each plugin has a `CHANGELOG.md`: newest first, one `## X.Y.Z - YYYY-MM-DD` section per release. `check-bump` fails if
  the current version has no section.
- **The tag format must change** from `<plugin>-v<version>` to `<plugin>--v<version>`. Claude Code resolves dependency
  ranges only through the second form. In a local test (Claude Code 2.1.346), a `2.0.0` dependency with only an old-style `1.0.0`
  tag left the dependent plugin at "failed to load"; adding the new-style tag fixed it. Update `release.mjs`,
  `release.yml`, `RELEASES.md` and `README.md`. Keep the existing `example-plugin-v0.1.0` tag.
- A breaking change in a dependency means a MAJOR bump there, then a new range and a bump in each dependent plugin.

## 8. READMEs

Every README follows [PLUGIN-GUIDELINES.md](PLUGIN-GUIDELINES.md#7-documentation). The one in `sdd-engineering` also covers:
the workflow diagram and both approval gates; what each agent takes, returns and may write; a worked example from
feature request to retro, with the prompts to type; the project profile; the dependencies and why each is needed; limits
and troubleshooting.

## 9. Delivery order

1. **Release tooling:** tag format, changelog check, hook-copy check.
2. **Verification** of the assumptions in section 10.
3. `engineering-practices` and `research-tools`.
4. `architecture-review`.
5. `sdd-engineering`, its README, and an end-to-end run in a sample repository.
6. Catalog: `marketplace.json`, root README table, `site/collections.json`.

## 10. Verified assumptions

Tested with throwaway plugins on Claude Code 2.1.346.

| # | Assumption | Result |
|---|---|---|
| V1 | An agent can preload a skill from another plugin by scoped name. The docs do not say. | **Holds** |
| V2 | `agent_type` in hook input is the scoped name, such as `sdd-engineering:reviewer` | **Holds.** The main session sends none |
| V3 | Subagents can read files in the plugin folder without a permission prompt | **Fails**, also for files inside a skill. Shared rules are therefore internal skills (`user-invocable: false`) that agents preload in full. For the reference files of the copied skills the README gives one `Read` permission rule, and agents carry on without a file they may not read |

## 11. Acceptance criteria

- **AC-1** WHEN a user installs `sdd-engineering@dev-digest` on a clean profile, all four plugins shall be installed and enabled.
- **AC-2** Each of the other three plugins shall install and work without `sdd-engineering`.
- **AC-3** Every row of the table in section 3 shall exist in the named plugin, and no shipped file shall point to a file that is not
  shipped, except files in the user's project.
- **AC-4** The agents, skills and scripts shall contain no DevDigest package names, paths or commands.
- **AC-5** IF an agent or skill refers to a component of another plugin, THEN that component shall exist and its plugin shall be a
  declared dependency. CI checks this.
- **AC-6** IF the spec or plan is not `approved`, THEN `run-plan` shall stop before starting any agent.
- **AC-7** WHEN a plan has several lanes, `run-plan` shall start one `reviewer` per lane.
- **AC-8** IF a guarded agent runs a Bash command that is not on the allowlist, THEN the hook shall block it.
- **AC-9** The hook shall not block any Bash command from the main session or an unguarded agent.
- **AC-10** WHEN the workflow runs in a sample repository without a profile, it shall reach spec status `implemented`.
- **AC-11** Every copied skill except `next-best-practices` (section 4) shall have an entry in `THIRD_PARTY_NOTICES.md`.
- **AC-12** `claude plugin validate . --strict`, `check-marketplace.mjs` and the CI test install shall pass.
