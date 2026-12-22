## Summary

<!-- What does this PR change and why? -->

## Type of change

- [ ] New plugin
- [ ] Change to an existing plugin
- [ ] Marketplace catalog / CI / docs only

## Affected plugins

<!-- plugin-name: old version -> new version. Write "none" for repo-only changes. -->

## Checklist

- [ ] `claude plugin validate . --strict` passes
- [ ] `node scripts/check-marketplace.mjs .` passes
- [ ] Tested with `claude --plugin-dir ./plugins/<name>` and a real install (`<name>@dev-digest`)
- [ ] `version` bumped with `node scripts/release.mjs bump <plugin> <level>` per [docs/RELEASES.md](../docs/RELEASES.md)
- [ ] `name` in `plugin.json` matches the `marketplace.json` entry
- [ ] Everything is in English: descriptions (marketplace entry, `plugin.json`, skill/agent frontmatter), skill text, READMEs, docs
- [ ] Plugin is self-contained: no `../` paths, no outside symlinks, no Git LFS
- [ ] No secrets; hooks/MCP/scripts reviewed against [docs/SECURITY.md](../docs/SECURITY.md)
- [ ] Plugin README and the root README plugin table are updated

## Notes for reviewers

<!-- Anything that needs special attention: new network hosts, new dependencies, hooks, breaking changes. -->
