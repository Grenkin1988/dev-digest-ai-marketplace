# Project profile template

Copy this to `.claude/sdd-profile.md` in your repository and keep only what applies. Every
section is optional: agents fall back to the defaults in the `workflow-rules` skill. Never put secrets here.

~~~markdown
# SDD profile

## Packages

| Package | Folder | What it is |
|---------|--------|------------|
| api | `services/api` | Fastify + Drizzle HTTP API, layered: route → service → repository |
| web | `apps/web` | Next.js client; data only through hooks in `src/lib/hooks` |

## Folders

- Specs: `specs/`
- Plans: `docs/plans/`
- Retros: `docs/retros/`

## Do not touch

- `services/api/migrations/`: applied migrations
- `apps/web/src/vendor/`: vendored code

## Architecture rules

- New API modules are registered in `services/api/src/modules/index.ts`.
- UI strings go through the message files.

## Verify

```json
{
  "base": "main",
  "packages": {
    "api": {
      "path": "services/api",
      "install": "npm ci",
      "checks": {
        "lint": "npm run lint",
        "typecheck": "npm run typecheck",
        "test": "npm test"
      }
    },
    "web": {
      "path": "apps/web",
      "needs": ["api"],
      "checks": {
        "test": "npm test",
        "build": { "run": "npm run build", "fullOnly": true, "skipIfPortOpen": 3000 }
      }
    }
  },
  "e2e": { "run": "npm --prefix e2e test", "needs": ["api", "web"] }
}
```
~~~

## The Verify block

| Key | Meaning |
|-----|---------|
| `base` | Branch that quick mode compares with. Default: the remote's default branch, then `main` or `master` |
| `packages.<name>.path` | Folder of the package. Default: its name |
| `install` | Command for `--bootstrap`. Default: by lockfile |
| `needs` | Packages whose dependencies must be installed too |
| `checks` | Name → command, run in the package folder. Any language: `pytest -q`, `go test ./...` |
| `fullOnly` | Run only with `--full` |
| `skipIfPortOpen` | Report the check as skipped while something listens on that port (for example a build that shares its output folder with the dev server) |
| `e2e` | Command for `--e2e`, run in the repository root |

The commands run in the system shell with your permissions, like the project's own scripts. Review
changes to this file as you review code.
