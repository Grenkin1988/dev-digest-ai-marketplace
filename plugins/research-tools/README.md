# research-tools

A read-only `researcher` agent. Give it one concrete question about your repository, about external docs, or both. It returns a
report with evidence (`file:line` or a URL) and a list of what it could not find. If the question is vague, it asks instead of
guessing.

## Installation

```
/plugin marketplace add Grenkin1988/dev-digest-ai-marketplace
/plugin install research-tools@dev-digest
```

## Components

| Component | Invocation | Description |
|---|---|---|
| Agent `researcher` | `research-tools:researcher` | Repository and external research with cited evidence |

Example prompts:

- "Use the research-tools:researcher agent: where do we validate webhook signatures, and what happens on failure?"
- "Use the research-tools:researcher agent: does the version of Fastify we use support X?"

`sdd-engineering` uses it when a spec needs a fact that a few reads can't settle.

## Configuration, permissions and network

- The agent has no tools that edit files and can't start other agents. Its Bash use is read-only **by instruction**, not by a
  technical guard, so review the commands it asks to run.
- External research uses WebSearch and WebFetch and may open any public site. The agent is told never to put your code, names or
  private details into a query.
