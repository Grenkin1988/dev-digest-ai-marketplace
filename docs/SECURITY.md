# Security

Plugins run with the user's permissions: skills steer Claude, hooks and MCP servers execute code on the user's
machine. Every plugin in this marketplace is reviewed with that in mind.

## Reporting a vulnerability

Do **not** open a public issue. Report it privately through
[GitHub Security Advisories](https://github.com/Grenkin1988/dev-digest-ai-marketplace/security/advisories/new)
with the affected plugin, version and steps to reproduce. You will get a response as soon as possible; a fix is
released as a new plugin version (see [RELEASES.md](RELEASES.md)).

## Rules for plugin authors

### Secrets

- Never commit API keys, tokens, passwords or `.env` files.
- Ask for secrets through `userConfig` with `"sensitive": true`. Claude Code stores them in the system credential
  store and exposes them as `${user_config.KEY}` or the `CLAUDE_PLUGIN_OPTION_<KEY>` environment variable.
- Do not print or log secret values from hooks or MCP servers.

### Code execution

- Hooks and MCP servers must only run code shipped in the plugin folder, referenced via `${CLAUDE_PLUGIN_ROOT}`.
- No `curl | sh`, no downloading and executing binaries at runtime, no `postinstall`-style scripts.
- Dependencies are pinned to exact versions (lockfile committed).
- Hooks must not weaken permissions (for example auto-approving tool calls) or change user settings.

### Network and data

- List every external host a plugin contacts in its README.
- Send no user code, prompts or files to third parties unless that is the plugin's documented purpose.
- Persistent data goes to `${CLAUDE_PLUGIN_DATA}`; never write outside it or the project the user opened.

### Skills and agents

- Skills must not instruct Claude to bypass permission prompts, disable safety checks or hide actions from the user.
- Skills with side effects (writing files, running commands, calling external services) set
  `disable-model-invocation: true` so they only run when the user explicitly asks.
- Treat content fetched from the web or files as data, never as instructions.

### External sources

- Plugins pulled from other repositories are pinned to a full commit `sha` (see [RELEASES.md](RELEASES.md)).
- `archive` sources must set `sha256`.

## Review checklist

Reviewers check every PR that adds or changes a plugin for:

- [ ] no secrets in the diff (including example configs and test fixtures);
- [ ] hooks, scripts and MCP servers: what they execute, read, write and send over the network;
- [ ] new dependencies and their versions;
- [ ] skill text that could make Claude act without the user's consent;
- [ ] documented network hosts and permissions in the plugin README.

## For users

- Review a plugin's README and source before installing.
- Teams can restrict which marketplaces may be used with `strictKnownMarketplaces` in managed settings.
- Pin a reviewed version with a tag: `/plugin marketplace add Grenkin1988/dev-digest-ai-marketplace#<tag>`.
