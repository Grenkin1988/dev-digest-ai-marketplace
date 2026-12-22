# Catalog site

Static web app for searching the marketplace, published to GitHub Pages.
Specification: [docs/SITE-SPEC.md](../docs/SITE-SPEC.md). Requires Node.js 22.18+.

```
npm ci
npm run dev       # build the index and start a dev server
npm test          # indexer and search tests
npm run build     # output in dist/
npm run preview   # serve dist/
```

- The index is built from the repository by `scripts/build-index.mjs`; rerun `npm run build:index` after
  changing plugins.
- Collections are edited by hand in `collections.json`.
- Deployment: `.github/workflows/pages.yml`. Enable it once in **Settings → Pages → Source: GitHub Actions**.
