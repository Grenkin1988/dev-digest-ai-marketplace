import { t, kindLabels } from "../i18n/en";
import { entryHref, searchHref } from "../router";
import { KINDS, type Entry } from "../types";
import { CommandLine, CopyButton, installCommand, KindBadge, kindStyle, Markdown, ReleaseList, useApp } from "../ui";

function Install({ entry }: { entry: Entry }) {
  const { catalog } = useApp();
  const command = installCommand(entry.plugin, catalog.marketplace.name);
  return (
    <div className="row wrap install">
      <CommandLine command={command} />
      <CopyButton text={command} className="btn primary large" />
      <a className="btn large" href={entry.githubUrl} target="_blank" rel="noreferrer">
        {t.viewOnGithub}
      </a>
    </div>
  );
}

export function PluginDetail({ plugin }: { plugin: Entry }) {
  const { catalog } = useApp();
  const parts = catalog.entries.filter((e) => e.plugin === plugin.name && e.kind !== "plugin");
  const releases = catalog.releases.filter((r) => r.plugin === plugin.name);
  return (
    <main className="page">
      <a className="small dim" href="#/search?kind=plugin">
        {t.back}
      </a>
      <div className="row wrap title">
        <KindBadge kind="plugin" />
        <h1>{plugin.displayName}</h1>
        {plugin.version && (
          <span className="badge" style={kindStyle("plugin")}>
            v{plugin.version}
          </span>
        )}
        {plugin.health?.length ? (
          plugin.health.map((h) => (
            <span key={h} className="badge" style={kindStyle("command")}>
              ! {h}
            </span>
          ))
        ) : (
          <span className="badge" style={kindStyle("skill")}>
            {t.healthy}
          </span>
        )}
      </div>
      <p className="dim">{plugin.description}</p>
      <div className="mono small faint">
        {plugin.author}
        {plugin.updated && ` · ${t.updated} ${plugin.updated}`}
      </div>
      <div className="tags">
        {plugin.keywords.map((k) => (
          <a key={k} className="mono small faint" href={searchHref({ keyword: k })}>
            #{k}
          </a>
        ))}
      </div>

      <Install entry={plugin} />

      {parts.length > 0 && (
        <section>
          <h2>{t.contents}</h2>
          {KINDS.map((k) => {
            const items = parts.filter((e) => e.kind === k);
            return (
              items.length > 0 && (
                <div key={k} style={kindStyle(k)}>
                  <h3 className="group">
                    <span className="dot" />
                    {kindLabels[k]} <span className="mono faint">{items.length}</span>
                  </h3>
                  <div className="grid small-grid">
                    {items.map((e) => (
                      <a key={e.id} className="panel item" href={entryHref(e)}>
                        <span className="row between wrap">
                          <strong>{e.displayName}</strong>
                          <span className="mono small accent">{e.invocation}</span>
                        </span>
                        <span className="small dim ellipsis">{e.description}</span>
                      </a>
                    ))}
                  </div>
                </div>
              )
            );
          })}
        </section>
      )}

      {!!plugin.dependencies?.length && (
        <section>
          <h2>{t.dependencies}</h2>
          <div className="chips start">
            {plugin.dependencies.map((d) =>
              catalog.entries.some((e) => e.id === `plugin:${d}`) ? (
                <a key={d} className="chip" href={`#/plugin/${encodeURIComponent(d)}`}>
                  {d}
                </a>
              ) : (
                <span key={d} className="chip">
                  {d}
                </span>
              ),
            )}
            <a className="small" href="#/graph">
              {t.showInGraph}
            </a>
          </div>
        </section>
      )}

      {plugin.bodyPath && (
        <section>
          <h2>{t.readme}</h2>
          <Markdown entry={plugin} />
        </section>
      )}

      <section>
        <h2>{t.changelog}</h2>
        <ReleaseList releases={releases} />
      </section>
    </main>
  );
}

export function ArtifactDetail({ entry }: { entry: Entry }) {
  const { catalog } = useApp();
  const parent = catalog.entries.find((e) => e.id === `plugin:${entry.plugin}`);
  return (
    <main className="page">
      <nav className="small dim" aria-label="Breadcrumb">
        <a href="#/search">{t.brand}</a> / <a href={`#/plugin/${encodeURIComponent(entry.plugin)}`}>{parent?.displayName ?? entry.plugin}</a> /{" "}
        {entry.name}
      </nav>
      <div className="row wrap title">
        <KindBadge kind={entry.kind} />
        <h1>{entry.displayName}</h1>
      </div>
      <p className="dim">{entry.description}</p>
      {entry.invocation && (
        <>
          <h2 className="eyebrow">{t.invocation}</h2>
          <div className="row">
            <CommandLine command={entry.invocation} />
            <CopyButton text={entry.invocation} label={t.copy} className="btn large" />
          </div>
        </>
      )}
      {!!entry.tools?.length && (
        <>
          <h2 className="eyebrow">{t.tools}</h2>
          <div className="chips start">
            {entry.tools.map((tool) => (
              <span key={tool} className="chip">
                {tool}
              </span>
            ))}
          </div>
        </>
      )}
      {entry.model && (
        <p className="mono small faint">
          {t.model}: {entry.model}
        </p>
      )}
      <Install entry={entry} />
      {entry.bodyPath && (
        <section>
          <h2>{t.documentation}</h2>
          <Markdown entry={entry} />
        </section>
      )}
    </main>
  );
}
