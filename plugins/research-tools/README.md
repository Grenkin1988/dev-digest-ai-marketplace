# research-tools

A read-only `researcher` agent that answers one concrete question about your repository, about external documentation, or both.
Every finding comes with evidence: `file:line` for code, a URL for the web. What it couldn't find or confirm, it says so.

## Installation

```
/plugin marketplace add Grenkin1988/dev-digest-ai-marketplace
/plugin install research-tools@dev-digest
```

## When to use it

- You want an answer you can check, not a guess.
- The search is broad. The agent reads the files in its own context, so your main session gets only the report.
- You need to compare your code with the current docs of a library.

For a quick look at one known file, just ask Claude directly.

## How to use it

Name the agent and ask **one concrete question** with a scope:

| Goal | Prompt |
|---|---|
| Understand your code | "Use research-tools:researcher: where do we validate webhook signatures, and what happens on failure?" |
| Check a library | "Use research-tools:researcher: does the Fastify version we use support async `onRequest` hooks? Check the official docs." |
| Both | "Use research-tools:researcher: do we follow the current Stripe advice on idempotency keys?" |
| Several questions | "Start one research-tools:researcher per question, in parallel: …" |

If the question is vague ("look into auth"), the agent does no research. It returns up to five clarifying questions, and Claude
passes them to you.

## What you get

Every report starts with the date and the commit it was made at, so you can tell later whether it is stale.

| Question about | Report contains |
|---|---|
| The repository | Direct answer, findings with `file:line`, a flow or map when useful, docs consulted, what was not found, next steps |
| External sources | Direct answer, the library version your project uses, findings with source, date and confidence, contradictions between sources, what it means for your code, links, what was not found |

## Components

| Component | Invocation | Model | Tools |
|---|---|---|---|
| Agent `researcher` | `research-tools:researcher` | Sonnet | Read, Grep, Glob, Bash, WebSearch, WebFetch |

It can't edit files, use skills or start other agents.

[sdd-engineering](../sdd-engineering) depends on this plugin: its `spec-creator` calls `researcher` when a spec needs a fact that a few
reads can't settle.

## Configuration, permissions and network

- **Bash is read-only by instruction**, not by a technical guard. Review the commands it asks to run.
- **Network.** External research uses WebSearch and WebFetch and may open any public site. The agent is told never to put your code,
  names or private details into a query.
- There is nothing to configure, and the plugin has no hooks or MCP servers.

## Troubleshooting

| Problem | What to do |
|---|---|
| You get questions instead of an answer | Say what exactly you want to know and where to look: the repository, the web or both |
| Claude answers by itself | Use the full name, `research-tools:researcher` |
| "Not found / unverified" has the thing you need | Give a hint: a folder, a version, or the docs site to use |
