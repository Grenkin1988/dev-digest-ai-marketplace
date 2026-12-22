import { t } from "../i18n/en";
import { Card, CommandLine, CopyButton, installCommand, ReleaseList, useApp } from "../ui";

export function WhatsNew() {
  const { catalog } = useApp();
  return (
    <main className="page">
      <div className="row between wrap">
        <h1>{t.whatsNew}</h1>
        <span className="row">
          <span className="small dim">{t.subscribe}:</span>
          <a className="btn" href="./feed.xml">
            RSS
          </a>
          <a className="btn" href="./feed.json">
            JSON Feed
          </a>
        </span>
      </div>
      <ReleaseList releases={catalog.releases} />
    </main>
  );
}

export function Collections({ id }: { id?: string }) {
  const { catalog } = useApp();
  const current = catalog.collections.find((c) => c.id === id);
  if (id && !current) return <NotFound />;
  return (
    <main className="page wide">
      {current ? (
        <>
          <a className="small dim" href="#/collections">
            {t.back}
          </a>
          <h1>{current.title}</h1>
          <p className="dim">{current.description}</p>
          <div className="grid">
            {current.items.map((item) => {
              const entry = catalog.entries.find((e) => e.id === item);
              return entry && <Card key={item} entry={entry} />;
            })}
          </div>
        </>
      ) : (
        <>
          <h1>{t.collections}</h1>
          <div className="stack">
            {catalog.collections.map((c) => (
              <a key={c.id} className="panel item" href={`#/collections/${encodeURIComponent(c.id)}`}>
                <span className="row between">
                  <strong>{c.title}</strong>
                  <span className="small faint">{t.resultCount(c.items.length)}</span>
                </span>
                <span className="small dim">{c.description}</span>
              </a>
            ))}
          </div>
        </>
      )}
    </main>
  );
}

export function GettingStarted() {
  const { catalog } = useApp();
  const { name, repo } = catalog.marketplace;
  const example = catalog.entries.find((e) => e.kind === "plugin")?.name ?? "<plugin-name>";
  const steps = [
    ["Add the marketplace", "Registers this repository as a plugin source in Claude Code.", `/plugin marketplace add ${repo}`],
    ["Install a plugin", "Pick a plugin from the catalog and install it by name.", installCommand(example, name)],
    ["Get new versions", "Refresh the marketplace; auto-update is off by default for third-party sources.", `/plugin marketplace update ${name}`],
    ["Activate updates", "Reload plugins in a running session.", "/reload-plugins"],
  ];
  return (
    <main className="page">
      <h1>{t.gettingStarted}</h1>
      <p className="dim">{t.stepsIntro}</p>
      <ol className="steps">
        {steps.map(([title, text, command]) => (
          <li key={title}>
            <h2>{title}</h2>
            <p className="small dim">{text}</p>
            <CommandLine command={command}>
              <CopyButton text={command} label={t.copy} className="link" />
            </CommandLine>
          </li>
        ))}
      </ol>
      <p className="panel pad small dim">{t.updateNote}</p>
    </main>
  );
}

export function NotFound() {
  return (
    <main className="page">
      <div className="empty">
        <h2>{t.notFound}</h2>
        <a className="btn" href="#/">
          {t.back}
        </a>
      </div>
    </main>
  );
}
