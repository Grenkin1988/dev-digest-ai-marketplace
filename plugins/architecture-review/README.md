# architecture-review

A read-only `architecture-reviewer` agent. It checks a diff against your project's architecture: layer boundaries, dependency
direction, file placement, protected paths and import conventions. It runs your lint first, then reads the code, and returns
findings with `file:line`, the broken rule and a concrete fix. It does not review security, style or tests.

## Installation

```
/plugin marketplace add Grenkin1988/dev-digest-ai-marketplace
/plugin install architecture-review@dev-digest
```

This also installs [engineering-practices](../engineering-practices), whose `onion-architecture` and `frontend-architecture`
skills the agent uses.

## Components

| Component | Invocation | Description |
|---|---|---|
| Agent `architecture-reviewer` | `architecture-review:architecture-reviewer` | Reviews a diff or a file list |
| Hook `PreToolUse` on `Bash` | automatic | Limits that agent to read-only commands |

Example prompts:

- "Use the architecture-review:architecture-reviewer agent on this branch against main."
- "Use the architecture-review:architecture-reviewer agent on src/billing/**. Do-not-touch: src/vendor."

Your own rules come first: the brief, then `AGENTS.md`/`CLAUDE.md` and architecture docs, then lint rules, then the skills.
The better those files describe your layers, the better the review.

## Configuration, permissions and network

- **Hook.** `hooks/readonly-bash.mjs` runs on every Bash call and needs `node` on your `PATH`. It acts only on this agent
  and never restricts you, the main session or other agents. For the agent it allows read-only git and file commands, and the `lint`,
  `typecheck` and `test` scripts of `pnpm`, `npm` or `yarn`. Everything else is blocked. In a project with other tools the
  agent reports lint as not checked, unless you give it the output.
- The scripts it may run are your project's own, so they can do whatever those scripts do.
- To let the agent open the skills' reference files without a prompt, see
  [engineering-practices](../engineering-practices#configuration-permissions-and-network).
- It contacts no hosts.
