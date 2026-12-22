import { useEffect, useRef, useState } from "react";
import { t } from "./i18n/en";
import { entryHref, navigate } from "./router";
import type { Entry } from "./types";
import { kindStyle, useApp } from "./ui";

/** A native modal <dialog> gives focus trapping, Esc handling and focus return. */
export default function Palette({ onClose }: { onClose: () => void }) {
  const { search } = useApp();
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const items = search(query).slice(0, 8).map((h) => h.entry);

  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
  }, []);
  useEffect(() => {
    document.getElementById(`option-${active}`)?.scrollIntoView({ block: "nearest" });
  }, [active]);

  const open = (entry: Entry) => {
    onClose();
    navigate(entryHref(entry));
  };

  return (
    <dialog ref={dialog} className="palette" aria-label={t.palettePlaceholder} onClose={onClose} onClick={(e) => e.target === dialog.current && onClose()}>
      <input
        autoFocus
        role="combobox"
        aria-expanded="true"
        aria-controls="palette-list"
        aria-activedescendant={items.length ? `option-${active}` : undefined}
        placeholder={t.palettePlaceholder}
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setActive(0);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            const step = e.key === "ArrowDown" ? 1 : -1;
            setActive((i) => (i + step + items.length) % Math.max(items.length, 1));
          } else if (e.key === "Enter" && items[active]) open(items[active]);
        }}
      />
      <ul id="palette-list" role="listbox">
        {items.map((entry, i) => (
          <li key={entry.id} id={`option-${i}`} role="option" aria-selected={i === active} style={kindStyle(entry.kind)} onMouseMove={() => setActive(i)} onClick={() => open(entry)}>
            <span className="dot" />
            <span className="grow ellipsis">
              <strong>{entry.displayName}</strong> <span className="small faint">· {entry.plugin}</span>
            </span>
            <span className="mono small faint">{entry.kind}</span>
          </li>
        ))}
      </ul>
      {!items.length && <p className="dim pad">{t.paletteEmpty}</p>}
    </dialog>
  );
}
