import { useSyncExternalStore } from "react";

export interface Route {
  path: string[];
  params: URLSearchParams;
}

const subscribe = (notify: () => void) => {
  window.addEventListener("hashchange", notify);
  return () => window.removeEventListener("hashchange", notify);
};

const decode = (part: string) => {
  try {
    return decodeURIComponent(part);
  } catch {
    return part;
  }
};

export function useRoute(): Route {
  const hash = useSyncExternalStore(subscribe, () => window.location.hash);
  const [path, query] = hash.replace(/^#\/?/, "").split("?");
  return { path: path.split("/").filter(Boolean).map(decode), params: new URLSearchParams(query) };
}

export const searchHref = (params: Record<string, string | string[]> = {}) => {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) for (const v of [value].flat()) if (v) query.append(key, v);
  const text = query.toString();
  return `#/search${text ? `?${text}` : ""}`;
};

export const entryHref = (entry: { kind: string; id: string; name: string }) =>
  entry.kind === "plugin" ? `#/plugin/${encodeURIComponent(entry.name)}` : `#/artifact/${encodeURIComponent(entry.id)}`;

/** `replace` keeps typing in the search box from filling the browser history. */
export function navigate(href: string, replace = false) {
  if (replace) {
    window.history.replaceState(null, "", href);
    window.dispatchEvent(new HashChangeEvent("hashchange"));
  } else window.location.hash = href;
}
