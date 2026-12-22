import MiniSearch from "minisearch";
import type { Entry } from "./types.ts";

const STOP_WORDS = new Set(
  "a an and are as at be can do for from how i in is it me my need of on or some that the to want we with".split(" "),
);
// In "I need a skill for X" the kind word carries no information about X.
const FILLER = new Set(["skill", "skills", "plugin", "plugins"]);

export interface Hit {
  entry: Entry;
  score: number;
  terms: string[];
}

export function createSearch(entries: Entry[]) {
  const byId = new Map(entries.map((e) => [e.id, e]));
  const index = new MiniSearch<Entry>({
    fields: ["name", "displayName", "keywords", "description", "bodyText"],
    extractField: (doc, field) => {
      const value = doc[field as keyof Entry];
      return Array.isArray(value) ? value.join(" ") : (value as string);
    },
    processTerm: (term) => {
      const t = term.toLowerCase();
      return STOP_WORDS.has(t) ? null : t;
    },
    searchOptions: {
      boost: { name: 6, displayName: 6, keywords: 3, description: 2 },
      prefix: true,
      fuzzy: (term) => (term.length > 7 ? 2 : term.length > 3 ? 1 : false),
    },
  });
  index.addAll(entries);

  return (query: string): Hit[] => {
    const words = query.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w && !STOP_WORDS.has(w));
    const meaningful = words.filter((w) => !FILLER.has(w));
    const terms = (meaningful.length ? meaningful : words).join(" ");
    if (!terms) return entries.map((entry) => ({ entry, score: 0, terms: [] }));
    let found = index.search(terms, { combineWith: "AND" });
    if (!found.length) found = index.search(terms, { combineWith: "OR" });
    return found.map((r) => {
      const entry = byId.get(r.id)!;
      const exact = entry.name.toLowerCase() === query.trim().toLowerCase();
      return { entry, score: exact ? r.score * 10 : r.score, terms: r.terms };
    }).sort((a, b) => b.score - a.score);
  };
}
