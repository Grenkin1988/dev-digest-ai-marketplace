import { useState } from "react";
import { t, kindLabels } from "../i18n/en";
import { navigate, searchHref, type Route } from "../router";
import { KINDS, type Entry } from "../types";
import { Card, kindStyle, useApp } from "../ui";

type Facet = "kind" | "keyword" | "author" | "plugin";
const FACETS: Facet[] = ["kind", "keyword", "author", "plugin"];

const valuesOf = (e: Entry, facet: Facet): string[] => (facet === "keyword" ? e.keywords : [e[facet]]);

export default function Search({ route }: { route: Route }) {
  const { catalog, search } = useApp();
  const [open, setOpen] = useState(false);
  const q = route.params.get("q") ?? "";
  const sort = route.params.get("sort") ?? "relevance";
  const selected = Object.fromEntries(FACETS.map((f) => [f, route.params.getAll(f)])) as Record<Facet, string[]>;

  const results = search(q).filter(({ entry }) =>
    FACETS.every((f) => !selected[f].length || valuesOf(entry, f).some((v) => selected[f].includes(v))),
  );
  if (sort === "name") results.sort((a, b) => a.entry.displayName.localeCompare(b.entry.displayName));
  if (sort === "updated") results.sort((a, b) => b.entry.updated.localeCompare(a.entry.updated));

  const go = (patch: Record<string, string | string[]>) => navigate(searchHref({ q, sort: sort === "relevance" ? "" : sort, ...selected, ...patch }), true);
  const toggle = (f: Facet, v: string) => go({ [f]: selected[f].includes(v) ? selected[f].filter((x) => x !== v) : [...selected[f], v] });

  const options = (f: Facet) => {
    const counts = new Map<string, number>();
    for (const e of catalog.entries) for (const v of valuesOf(e, f)) counts.set(v, (counts.get(v) ?? 0) + 1);
    const all = [...counts];
    return f === "kind" ? KINDS.map((k) => [k, counts.get(k) ?? 0] as const) : all.sort((a, b) => a[0].localeCompare(b[0]));
  };
  const active = FACETS.reduce((n, f) => n + selected[f].length, 0);

  const group = (f: Facet, label: string) => (
    <fieldset>
      <legend>{label}</legend>
      <div className={f === "keyword" ? "chips start" : "facet-list"}>
        {options(f).map(([value, count]) => {
          const on = selected[f].includes(value);
          return (
            <button
              key={value}
              type="button"
              aria-pressed={on}
              className={f === "keyword" ? "chip" : "facet"}
              style={f === "kind" ? kindStyle(value as (typeof KINDS)[number]) : undefined}
              onClick={() => toggle(f, value)}
            >
              {f === "kind" && <span className="dot" />}
              <span className="grow ellipsis">{f === "kind" ? kindLabels[value as (typeof KINDS)[number]] : value}</span>
              {f !== "keyword" && <span className="mono small faint">{count}</span>}
            </button>
          );
        })}
      </div>
    </fieldset>
  );

  return (
    <main className="page search">
      <aside className={open ? "open" : ""}>
        <div className="row between">
          <button type="button" className="btn filters-toggle" aria-expanded={open} onClick={() => setOpen(!open)}>
            {t.filters}
            {active > 0 && ` (${active})`}
          </button>
          <span className="eyebrow filters-title">{t.filters}</span>
          {active > 0 && (
            <button type="button" className="link small" onClick={() => go({ kind: [], keyword: [], author: [], plugin: [] })}>
              {t.reset}
            </button>
          )}
        </div>
        <div className="facets">
          {group("kind", t.kind)}
          {group("keyword", t.keywords)}
          {group("author", t.author)}
          {group("plugin", t.plugin)}
        </div>
      </aside>
      <section>
        <div className="row between wrap results-head">
          <div>
            <h1>{q ? t.resultsFor(q) : t.browseHeading}</h1>
            <div className="small dim" role="status">
              {t.resultCount(results.length)}
            </div>
          </div>
          <label className="row small dim">
            {t.sort}
            <select value={sort} onChange={(e) => go({ sort: e.target.value === "relevance" ? "" : e.target.value })}>
              <option value="relevance">{t.sortRelevance}</option>
              <option value="name">{t.sortName}</option>
              <option value="updated">{t.sortUpdated}</option>
            </select>
          </label>
        </div>
        {results.length ? (
          <div className="grid">
            {results.map((r) => (
              <Card key={r.entry.id} entry={r.entry} terms={r.terms} />
            ))}
          </div>
        ) : (
          <div className="empty">
            <h2>{t.noResultsTitle}</h2>
            <p className="dim">{t.noResultsText}</p>
            <a className="btn" href="#/search">
              {t.reset}
            </a>
          </div>
        )}
      </section>
    </main>
  );
}
