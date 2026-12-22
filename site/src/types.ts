export const KINDS = ["plugin", "skill", "agent", "command", "hook", "mcp"] as const;
export type Kind = (typeof KINDS)[number];

export interface Entry {
  id: string;
  kind: Kind;
  name: string;
  displayName: string;
  description: string;
  plugin: string;
  keywords: string[];
  author: string;
  version: string;
  updated: string;
  githubUrl: string;
  bodyText: string;
  bodyPath?: string;
  invocation?: string;
  tools?: string[];
  model?: string;
  dependencies?: string[];
  health?: string[];
}

export interface Release {
  plugin: string;
  displayName: string;
  version: string;
  date: string;
  summary: string;
}

export interface Collection {
  id: string;
  title: string;
  description: string;
  items: string[];
}

export interface Catalog {
  marketplace: { name: string; description: string; repo: string; repoUrl: string };
  entries: Entry[];
  releases: Release[];
  collections: Collection[];
}
