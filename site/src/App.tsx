import { useCallback, useEffect, useMemo, useState } from "react";
import { t } from "./i18n/en";
import { navigate, searchHref, useRoute, type Route } from "./router";
import { createSearch } from "./search";
import type { Catalog } from "./types";
import { Ctx } from "./ui";
import Home from "./pages/Home";
import Search from "./pages/Search";
import Graph from "./pages/Graph";
import { ArtifactDetail, PluginDetail } from "./pages/Detail";
import { Collections, GettingStarted, NotFound, WhatsNew } from "./pages/Other";
import Palette from "./Palette";

async function writeClipboard(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const area = document.createElement("textarea");
    area.value = text;
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand("copy");
    area.remove();
    return ok;
  }
}

function Page({ route, catalog }: { route: Route; catalog: Catalog }) {
  const [page, id] = route.path;
  if (!page) return <Home />;
  if (page === "search") return <Search route={route} />;
  if (page === "graph") return <Graph />;
  if (page === "collections") return <Collections id={id} />;
  if (page === "whats-new") return <WhatsNew />;
  if (page === "getting-started") return <GettingStarted />;
  if (page === "plugin") {
    const plugin = catalog.entries.find((e) => e.id === `plugin:${id}`);
    return plugin ? <PluginDetail key={plugin.id} plugin={plugin} /> : <NotFound />;
  }
  if (page === "artifact") {
    const entry = catalog.entries.find((e) => e.id === id && e.kind !== "plugin");
    return entry ? <ArtifactDetail key={entry.id} entry={entry} /> : <NotFound />;
  }
  return <NotFound />;
}

const initialTheme = () => {
  try {
    const saved = localStorage.getItem("theme");
    if (saved === "dark" || saved === "light") return saved;
  } catch {
    // Storage can be blocked; fall back to the system preference.
  }
  return window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
};

export default function App() {
  const route = useRoute();
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [failed, setFailed] = useState(false);
  const [theme, setTheme] = useState<"dark" | "light">(initialTheme);
  const [palette, setPalette] = useState(false);
  const [toast, setToast] = useState<{ text: string; key: number } | null>(null);

  useEffect(() => {
    fetch("data/index.json")
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(r.statusText))))
      .then(setCatalog)
      .catch(() => setFailed(true));
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem("theme", theme);
    } catch {
      // Not persisted.
    }
  }, [theme]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.code === "KeyK") {
        e.preventDefault();
        setPalette((open) => !open);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 2500);
    return () => clearTimeout(timer);
  }, [toast]);

  const path = route.path.join("/");
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [path]);

  const copy = useCallback(async (text: string) => {
    const ok = await writeClipboard(text);
    setToast({ text: ok ? t.copiedToast : t.copyFailed, key: Date.now() });
    return ok;
  }, []);
  const search = useMemo(() => createSearch(catalog?.entries ?? []), [catalog]);

  if (!catalog)
    return (
      <p className="empty" role="status">
        {failed ? t.loadError : t.loading}
      </p>
    );

  const onSearchPage = route.path[0] === "search";
  const query = onSearchPage ? (route.params.get("q") ?? "") : "";

  return (
    <Ctx.Provider value={{ catalog, search, copy }}>
      <header>
        <a className="brand" href="#/">
          <span className="logo" aria-hidden>
            ◆
          </span>
          <strong>{t.brand}</strong>
          <span className="mono small faint market">{catalog.marketplace.name}</span>
        </a>
        <input
          type="search"
          aria-label={t.searchPlaceholder}
          placeholder={t.searchPlaceholder}
          value={query}
          onChange={(e) => {
            const params = onSearchPage ? new URLSearchParams(route.params) : new URLSearchParams();
            params.set("q", e.target.value);
            if (!e.target.value) params.delete("q");
            navigate(searchHref(Object.fromEntries([...params.keys()].map((k) => [k, params.getAll(k)]))), onSearchPage);
          }}
        />
        <button type="button" className="btn mono" aria-label="Open command palette" onClick={() => setPalette(true)}>
          Ctrl K
        </button>
        <button type="button" className="btn" aria-label="Toggle theme" onClick={() => setTheme(theme === "dark" ? "light" : "dark")}>
          {theme === "dark" ? "☾" : "☀"}
        </button>
      </header>

      <Page route={route} catalog={catalog} />

      <footer className="small faint">
        <a href={catalog.marketplace.repoUrl}>{t.footerRepo}</a>
        <a href="#/getting-started">{t.gettingStarted}</a>
        <a href="#/collections">{t.collections}</a>
        <a href="#/graph">{t.graph}</a>
        <a href="./feed.xml">RSS</a>
        <span>{t.resultCount(catalog.entries.length)}</span>
      </footer>

      {palette && <Palette onClose={() => setPalette(false)} />}
      {toast && (
        <div key={toast.key} className="toast" role="status">
          {toast.text}
        </div>
      )}
    </Ctx.Provider>
  );
}
