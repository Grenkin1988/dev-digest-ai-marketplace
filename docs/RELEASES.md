# Releases and Versioning

## How users get updates

Claude Code decides a plugin's version in this order:

1. `version` in the plugin's `plugin.json`;
2. `version` in the plugin's entry in `marketplace.json`;
3. otherwise, the git commit SHA.

In this repo every plugin sets `version` in `plugin.json` (and only there). That means:

- **Pushing commits alone ships nothing.** Users stay on the installed version until the `version` string changes.
- **Every change a user should receive needs a version bump** in the same PR.

Updates reach users when:

- they run `/plugin marketplace update dev-digest` (or `claude plugin marketplace update dev-digest`), or
- they enabled auto-update for the marketplace (`/plugin` → Marketplaces). Auto-update is **off by default**
  for third-party marketplaces; teams can turn it on with `"autoUpdate": true` in `extraKnownMarketplaces`.

After an update in a running session, users run `/reload-plugins`.

## Semantic versioning

Versions follow [SemVer](https://semver.org/) `MAJOR.MINOR.PATCH`:

| Change | Bump | Examples |
|---|---|---|
| Breaking | MAJOR | removed or renamed skill/agent, changed `userConfig` keys, changed hook behaviour users rely on |
| New functionality | MINOR | new skill, agent, hook or MCP server; new optional config |
| Fix | PATCH | wording of a skill, bug fix in a script, docs inside the plugin |

New plugins start at `0.1.0`. Move to `1.0.0` once the plugin is stable. A plugin that others depend on with `^1.0.0`
starts at `1.0.0`, because that range does not match `0.x`.

## Changelog

Every plugin you add or change has a `CHANGELOG.md` with one section per release, newest first:

```
## 1.1.0 - 2027-01-15

- What changed, from the user's point of view.
```

CI fails the PR if the current version of a changed plugin has no section. The catalog site shows these notes.

## Dependencies between plugins

A plugin lists the plugins it needs in `dependencies` in `plugin.json`:

```json
"dependencies": [{ "name": "research-tools", "version": "^1.0.0" }]
```

- Claude Code installs them automatically and picks the highest `<plugin>--v<version>` tag that satisfies the range.
  Without a matching tag it uses the current copy, and the dependent plugin fails to load if that is out of range.
- A MAJOR bump of a dependency needs a new range and a version bump in every plugin that depends on it.
  `check-marketplace.mjs` fails while a `^X.Y.Z` range does not match the current version.

Changes that touch only repo infrastructure (CI, root docs, scripts) need no plugin version bump.

## Release process

All release tooling is in [`scripts/release.mjs`](../scripts/release.mjs) (Node.js 22+, no dependencies).

1. Make your change in a branch, then bump the version:
   ```
   node scripts/release.mjs bump <plugin> patch     # or minor, major, or an explicit X.Y.Z
   ```
   Then describe the change in the plugin's `CHANGELOG.md`. The command only edits `version` in `plugins/<plugin>/.claude-plugin/plugin.json` and refuses to go down.
2. Open a PR. CI runs `claude plugin validate . --strict`, `scripts/check-marketplace.mjs`, a test install, and
   `release.mjs check-bump`, which **fails the PR if a plugin's files changed but its version did not go up** or its
   changelog has no section for that version.
3. After the PR is merged and validation on `main` passes, the [Tag releases](../.github/workflows/release.yml)
   workflow runs `release.mjs tag --all --push`: it creates an annotated tag `<plugin>--v<version>` for every plugin
   whose current version has no tag yet. Re-running it is safe. The double dash is required: Claude Code resolves
   dependency versions only through tags in this form. Older `<plugin>-v<version>` tags stay valid for rollback.

To tag by hand (for example if the workflow is disabled), on an up-to-date, clean `main`:

```
node scripts/release.mjs tag <plugin> --push    # or: tag --all --push
```

Tags are the release history and let users pin a version:
`/plugin marketplace add Grenkin1988/dev-digest-ai-marketplace#<tag>`. Never move or delete a pushed tag.

## Rollback

Claude Code only updates users when the `version` string changes. Publishing an **older** version number is not a
reliable way to reach them, and reverting commits without a bump reaches nobody. A rollback is therefore a
**roll-forward**: ship the old files under a new, higher version.

```
node scripts/release.mjs rollback <plugin> <good-version>
```

For example, if `my-plugin` 0.3.0 is broken and 0.2.1 was good:

1. `rollback my-plugin 0.2.1` replaces `plugins/my-plugin/` with its content at tag `my-plugin--v0.2.1`
   (files added since then are removed), sets the version to `0.3.1` and adds a changelog section if the plugin has a
   changelog. Changes are staged, nothing is committed.
2. Review `git diff --cached`. The plugin's entry in `marketplace.json` is not restored; the script warns if it
   differs from the tag.
3. Commit as `fix(my-plugin): roll back to v0.2.1`, open a PR, merge. CI tags `my-plugin--v0.3.1`.
4. Users get the fix on their next marketplace update. Tell them to run
   `/plugin marketplace update dev-digest` and `/reload-plugins` if it is urgent.

Then fix the bug properly in a later version (`0.3.2` or `0.4.0`).

For a broken **catalog** (`marketplace.json` itself), there is nothing to version: revert the commit with
`git revert <sha>` in a PR. One invalid catalog breaks installs of *every* plugin, which is why CI validates it
with `--strict` on every PR.

## Renaming and removing plugins

Avoid both: they break `enabledPlugins` for existing users. When unavoidable, record it in the `renames` map of
`.claude-plugin/marketplace.json` (append-only):

```json
{
  "renames": {
    "old-name": "new-name",
    "retired-plugin": null
  }
}
```

`null` marks a removed plugin. `renames` is append-only: never delete old entries.

## Plugins from other repositories

If a plugin's `source` points to another repository (`github`, `url`, `git-subdir`), pin it with both `ref`
(tag) and `sha` (full 40-character commit). Update both deliberately in a PR; never track a moving branch.
That plugin must be validated in its own repository: `claude plugin validate` here only checks local plugins.
