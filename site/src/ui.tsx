import { createContext, useContext, useEffect, useState, type CSSProperties, type ReactNode } from "react";
import MarkdownIt from "markdown-it";
import { t } from "./i18n/en";
import { entryHref, searchHref } from "./router";
import type { Catalog, Entry, Kind, Release } from "./types";
import type { Hit } from "./search";

export interface AppContext {
  catalog: Catalog;
  search: (query: string) => Hit[];
  copy: (text: string) => Promise<boolean>;
}
export const Ctx = createContext<AppContext>(null!);
export const useApp = () => useContext(Ctx);

export const kindStyle = (kind: Kind) => ({ "--kind": `var(--kind-${kind})` }) as CSSProperties;
export const installCommand = (plugin: string, marketplace: string) => `/plugin install ${plugin}@${marketplace}`;

export function Highlight({ text, terms }: { text: string; terms: string[] }) {
  if (!terms.length) return <>{text}</>;
  const escaped = [...terms].sort((a, b) => b.length - a.length).map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  return (
    <>
      {text.split(new RegExp(`(${escaped.join("|")})`, "gi")).map((part, i) => (i % 2 ? <mark key={i}>{part}</mark> : part))}
    </>
  );
}

export function CopyButton({ text, label = t.copyInstall, className = "btn" }: { text: string; label?: string; className?: string }) {
  const { copy } = useApp();
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (!done) return;
    const timer = setTimeout(() => setDone(false), 2000);
    return () => clearTimeout(timer);
  }, [done]);
  return (
    <button type="button" className={`${className}${done ? " done" : ""}`} title={text} onClick={async () => setDone(await copy(text))}>
      {done ? t.copied : label}
    </button>
  );
}

export function CommandLine({ command, children }: { command: string; children?: ReactNode }) {
  return (
    <div className="command">
      <span className="faint" aria-hidden>
        &gt;
      </span>
      <code>{command}</code>
      {children}
    </div>
  );
}

export const KindBadge = ({ kind }: { kind: Kind }) => (
  <span className="badge kind" style={kindStyle(kind)}>
    {kind === "mcp" ? "MCP" : kind}
  </span>
);

export function Card({ entry, terms = [] }: { entry: Entry; terms?: string[] }) {
  const { catalog } = useApp();
  return (
    <article className="card">
      <div className="card-body">
        <div className="row between">
          <KindBadge kind={entry.kind} />
          {entry.version && <span className="mono small faint">v{entry.version}</span>}
        </div>
        <h3>
          <a href={entryHref(entry)}>
            <Highlight text={entry.displayName} terms={terms} />
          </a>
        </h3>
        <p className="clamp">
          <Highlight text={entry.description} terms={terms} />
        </p>
        {entry.invocation && <div className="mono small accent">{entry.invocation}</div>}
        <div className="tags">
          {entry.keywords.slice(0, 3).map((k) => (
            <a key={k} className="mono small faint" href={searchHref({ keyword: k })}>
              #{k}
            </a>
          ))}
        </div>
      </div>
      <div className="card-foot">
        <span className="ellipsis small faint">{entry.kind === "plugin" ? entry.author : `${entry.plugin} · ${entry.author}`}</span>
        <div className="row">
          <CopyButton text={installCommand(entry.plugin, catalog.marketplace.name)} />
          <a className="btn primary" href={entryHref(entry)}>
            {t.open}
          </a>
        </div>
      </div>
    </article>
  );
}

export function ReleaseList({ releases }: { releases: Release[] }) {
  if (!releases.length) return <p className="dim">{t.noReleases}</p>;
  return (
    <div className="stack">
      {releases.map((r) => (
        <a key={`${r.plugin}@${r.version}`} className="panel release" href={`#/plugin/${encodeURIComponent(r.plugin)}`}>
          <span className="badge" style={kindStyle("plugin")}>
            v{r.version}
          </span>
          <span className="grow">
            <strong>{r.displayName}</strong>
            <span className="dim summary">{r.summary}</span>
          </span>
          <span className="mono small faint">{r.date}</span>
        </a>
      ))}
    </div>
  );
}

// html: false escapes raw HTML, and markdown-it rejects javascript: links by default.
const md = new MarkdownIt({ html: false, linkify: true });
// Images would request third-party hosts, so show their alt text instead.
md.renderer.rules.image = (tokens, i) => md.utils.escapeHtml(tokens[i].content);
const isWeb = (href: string) => /^(https?:|mailto:)/i.test(href);
md.renderer.rules.link_open = (tokens, i, options, _env, self) => {
  const token = tokens[i];
  // Relative links point into the repository, not into this site.
  const href = String(token.attrGet("href") ?? "");
  const base = (_env as { base: string }).base;
  if (!isWeb(href)) token.attrSet("href", new URL(href, base).href);
  token.attrSet("target", "_blank");
  token.attrSet("rel", "noopener noreferrer");
  return self.renderToken(tokens, i, options);
};

export function Markdown({ entry }: { entry: Entry }) {
  const [state, setState] = useState<{ path?: string; html: string }>({ html: "" });
  const path = entry.bodyPath;
  useEffect(() => {
    if (!path) return;
    let live = true;
    fetch(path)
      .then((r) => (r.ok ? r.text() : Promise.reject(new Error(r.statusText))))
      .then((text) => {
        const base = entry.kind === "plugin" ? `${entry.githubUrl}/` : entry.githubUrl;
        if (live) setState({ path, html: md.render(text, { base }) });
      })
      .catch(() => live && setState({ path, html: "" }));
    return () => {
      live = false;
    };
  }, [path, entry]);
  if (!path) return null;
  if (state.path !== path) return <p className="dim">{t.loading}</p>;
  return <div className="panel markdown" dangerouslySetInnerHTML={{ __html: state.html }} />;
}
