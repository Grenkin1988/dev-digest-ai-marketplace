import { t, kindLabels } from "../i18n/en";
import { navigate, searchHref } from "../router";
import { KINDS } from "../types";
import { kindStyle, ReleaseList, useApp } from "../ui";

export default function Home() {
  const { catalog } = useApp();
  const { entries, releases, marketplace } = catalog;
  const count = (kind: string) => entries.filter((e) => e.kind === kind).length;

  const frequency = new Map<string, number>();
  for (const e of entries) for (const k of e.keywords) frequency.set(k, (frequency.get(k) ?? 0) + 1);
  const chips = [...frequency].sort((a, b) => b[1] - a[1]).slice(0, 7);

  return (
    <main className="page wide home">
      <section className="hero">
        <div className="eyebrow">{t.heroEyebrow}</div>
        <h1>
          {t.heroTitle[0]}
          <br />
          {t.heroTitle[1]}
        </h1>
        <p className="dim">{t.heroText}</p>
        <form
          role="search"
          onSubmit={(e) => {
            e.preventDefault();
            navigate(searchHref({ q: new FormData(e.currentTarget).get("q") as string }));
          }}
        >
          <input
            className="hero-input"
            name="q"
            aria-label={t.searchPlaceholder}
            placeholder={t.heroPlaceholder}
            autoComplete="off"
          />
        </form>
        <div className="chips">
          {chips.map(([k]) => (
            <a key={k} className="chip" href={searchHref({ keyword: k })}>
              #{k}
            </a>
          ))}
        </div>
      </section>

      {!entries.length ? (
        <section className="empty">
          <h2>{t.emptyTitle}</h2>
          <p className="dim">{t.emptyText}</p>
          <div className="row center">
            <a className="btn primary" href="#/getting-started">
              {t.gettingStarted}
            </a>
            <a className="btn" href={`${marketplace.repoUrl}/blob/main/CONTRIBUTING.md`}>
              CONTRIBUTING.md
            </a>
          </div>
        </section>
      ) : (
        <>
          <section className="stats">
            {KINDS.map((k) => (
              <a key={k} className="panel stat" href={searchHref({ kind: k })}>
                <span className="number mono">{count(k)}</span>
                <span className="small dim">{kindLabels[k]}</span>
              </a>
            ))}
          </section>

          <section>
            <div className="row between">
              <h2>{t.whatsNew}</h2>
              <a className="small dim" href="#/whats-new">
                {t.allReleases}
              </a>
            </div>
            <ReleaseList releases={releases.slice(0, 4)} />
          </section>

          <section>
            <h2>{t.browseByKind}</h2>
            <div className="chips start">
              {KINDS.map((k) => (
                <a key={k} className="panel browse" style={kindStyle(k)} href={searchHref({ kind: k })}>
                  <span className="dot" />
                  {kindLabels[k]}
                  <span className="mono small faint">{count(k)}</span>
                </a>
              ))}
              <a className="panel browse" href="#/collections">
                {t.collections}
              </a>
              <a className="panel browse" href="#/graph">
                {t.graph}
              </a>
            </div>
          </section>
        </>
      )}
    </main>
  );
}
