import { useRef, useState, type PointerEvent } from "react";
import { t } from "../i18n/en";
import type { Entry } from "../types";
import { useApp } from "../ui";

const W = 190;
const H = 44;

/** Layered layout: a plugin sits one column to the right of the deepest plugin that depends on it. */
function layout(plugins: Entry[]) {
  const names = new Set(plugins.map((p) => p.name));
  const depth = new Map(plugins.map((p) => [p.name, 0]));
  // Bounded passes so that a dependency cycle cannot loop forever.
  for (let pass = 0; pass < plugins.length; pass++)
    for (const p of plugins)
      for (const d of p.dependencies ?? [])
        if (names.has(d)) depth.set(d, Math.min(plugins.length - 1, Math.max(depth.get(d)!, depth.get(p.name)! + 1)));
  const rows = new Map<number, number>();
  return new Map(
    plugins.map((p) => {
      const column = depth.get(p.name)!;
      const row = rows.get(column) ?? 0;
      rows.set(column, row + 1);
      return [p.name, { x: 20 + column * (W + 90), y: 20 + row * (H + 24), plugin: p }];
    }),
  );
}

export default function Graph() {
  const { catalog } = useApp();
  const nodes = layout(catalog.entries.filter((e) => e.kind === "plugin"));
  const [view, setView] = useState({ x: 0, y: 0, zoom: 1 });
  const last = useRef<{ x: number; y: number } | null>(null);
  const edges = [...nodes.values()].flatMap((from) =>
    (from.plugin.dependencies ?? []).flatMap((d) => (nodes.has(d) ? [{ from, to: nodes.get(d)! }] : [])),
  );

  const move = (e: PointerEvent) => {
    if (!last.current) return;
    const dx = e.clientX - last.current.x;
    const dy = e.clientY - last.current.y;
    last.current = { x: e.clientX, y: e.clientY };
    setView((v) => ({ ...v, x: v.x + dx, y: v.y + dy }));
  };
  const zoom = (factor: number) => setView((v) => ({ ...v, zoom: Math.min(2.5, Math.max(0.4, v.zoom * factor)) }));

  return (
    <main className="page wide">
      <h1>{t.graph}</h1>
      <p className="small dim">
        {t.graphLegend}
        {!edges.length && ` ${t.noDependencies}`}
      </p>
      <div className="row">
        <button type="button" className="btn" aria-label="Zoom in" onClick={() => zoom(1.2)}>
          +
        </button>
        <button type="button" className="btn" aria-label="Zoom out" onClick={() => zoom(1 / 1.2)}>
          −
        </button>
        <button type="button" className="btn" onClick={() => setView({ x: 0, y: 0, zoom: 1 })}>
          {t.reset}
        </button>
      </div>
      <svg
        className="panel graph"
        onPointerDown={(e) => (last.current = { x: e.clientX, y: e.clientY })}
        onPointerMove={move}
        onPointerUp={() => (last.current = null)}
        onPointerLeave={() => (last.current = null)}
      >
        <defs>
          <marker id="arrow" viewBox="0 0 10 10" refX="10" refY="5" markerWidth="7" markerHeight="7" orient="auto">
            <path d="M0 0L10 5L0 10z" fill="var(--text-faint)" />
          </marker>
        </defs>
        <g transform={`translate(${view.x} ${view.y}) scale(${view.zoom})`}>
          {edges.map(({ from, to }) => (
            <line
              key={`${from.plugin.name}>${to.plugin.name}`}
              x1={from.x + W}
              y1={from.y + H / 2}
              x2={to.x}
              y2={to.y + H / 2}
              stroke="var(--text-faint)"
              markerEnd="url(#arrow)"
            />
          ))}
          {[...nodes.values()].map(({ x, y, plugin }) => (
            <a key={plugin.name} href={`#/plugin/${encodeURIComponent(plugin.name)}`}>
              <rect x={x} y={y} width={W} height={H} rx="10" />
              <text x={x + W / 2} y={y + H / 2 + 4} textAnchor="middle">
                {plugin.displayName.length > 24 ? `${plugin.displayName.slice(0, 23)}…` : plugin.displayName}
              </text>
            </a>
          ))}
        </g>
      </svg>
    </main>
  );
}
