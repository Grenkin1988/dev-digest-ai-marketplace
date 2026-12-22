#!/usr/bin/env node
// Builds the static catalog data for the site from the marketplace repository.
//   node scripts/build-index.mjs [--root <repo>] [--out <public dir>]
// Built-in modules only. Broken files are skipped with a warning.
import { readFileSync, writeFileSync, existsSync, readdirSync, mkdirSync, rmSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const SITE_DIR = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const BODY_TEXT_LIMIT = 4000;

/** Minimal YAML frontmatter: scalars, quoted strings, folded/literal blocks, inline and block lists. */
export function parseFrontmatter(source) {
  const text = source.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n");
  const match = /^---\n([\s\S]*?)\n---[ \t]*(\n|$)/.exec(text);
  if (!match) return { data: {}, body: text };
  const data = {};
  const lines = match[1].split("\n");
  const unquote = (s) => s.trim().replace(/^(["'])([\s\S]*)\1$/, "$2");
  for (let i = 0; i < lines.length; i++) {
    const pair = /^([A-Za-z0-9_-]+):[ \t]*(.*)$/.exec(lines[i]);
    if (!pair) continue;
    const [, key, raw] = pair;
    const nested = [];
    while (i + 1 < lines.length && /^(\s+|-\s|$)/.test(lines[i + 1])) nested.push(lines[++i].trim());
    const rest = nested.filter(Boolean);
    if (/^[>|][+-]?$/.test(raw)) data[key] = rest.join(raw.startsWith("|") ? "\n" : " ");
    else if (raw === "" && rest[0]?.startsWith("- ")) data[key] = rest.map((l) => unquote(l.slice(2)));
    else if (raw.startsWith("[")) data[key] = raw.replace(/^\[|\]$/g, "").split(",").map(unquote).filter(Boolean);
    else data[key] = unquote([raw, ...rest].join(" "));
  }
  return { data, body: text.slice(match[0].length) };
}

export function stripMarkdown(md) {
  return md
    .replace(/^```.*$/gm, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/^\s{0,3}(#{1,6}|>|[-*+]|\d+\.)\s+/gm, "")
    .replace(/[*`|~]|^-{3,}$/gm, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const toList = (value) =>
  Array.isArray(value) ? value.map(String) : typeof value === "string" ? value.split(/,(?![^(]*\))/).map((s) => s.trim()).filter(Boolean) : [];

const xmlEscape = (s) => String(s).replace(/[<>&'"]/g, (c) => `&#${c.charCodeAt(0)};`);

export function build({ root, out, collectionsFile = join(SITE_DIR, "collections.json"), siteUrl } = {}) {
  const warnings = [];
  const warn = (message) => warnings.push(message);

  const readText = (path) => readFileSync(path, "utf8");
  const readJson = (path) => {
    if (!existsSync(path)) return null;
    try {
      return JSON.parse(readText(path));
    } catch (error) {
      warn(`${path}: invalid JSON (${error.message})`);
      return null;
    }
  };
  const list = (dir) => (existsSync(dir) ? readdirSync(dir, { withFileTypes: true }) : []);
  const git = (...args) => {
    try {
      return execFileSync("git", ["-C", root, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
    } catch {
      return "";
    }
  };

  const marketplace = readJson(join(root, ".claude-plugin", "marketplace.json"));
  if (!marketplace) throw new Error("cannot read .claude-plugin/marketplace.json");

  const remote = git("remote", "get-url", "origin");
  const slug =
    process.env.GITHUB_REPOSITORY ||
    /github\.com[:/]([^/]+\/[^/]+?)(\.git)?$/.exec(remote)?.[1] ||
    "Grenkin1988/dev-digest-ai-marketplace";
  const repoUrl = `https://github.com/${slug}`;
  const [owner, repoName] = slug.split("/");
  siteUrl ??= process.env.SITE_URL || `https://${owner.toLowerCase()}.github.io/${repoName}/`;
  if (!siteUrl.endsWith("/")) siteUrl += "/";
  const branch = "main";

  rmSync(join(out, "data"), { recursive: true, force: true });
  mkdirSync(join(out, "data", "bodies"), { recursive: true });

  const entries = [];
  const releases = [];

  const add = (entry, body) => {
    if (entries.some((e) => e.id === entry.id)) return warn(`duplicate id ${entry.id} skipped`);
    if (body?.trim()) {
      entry.bodyPath = `data/bodies/${entry.id.replace(/[^A-Za-z0-9._-]/g, "__")}.md`;
      writeFileSync(join(out, entry.bodyPath), body);
    }
    entry.bodyText = stripMarkdown(body ?? "").slice(0, BODY_TEXT_LIMIT);
    entries.push(entry);
  };

  const releasesFor = (plugin, rel) => {
    const manifest = `${rel}/.claude-plugin/plugin.json`;
    const changelogPath = join(root, rel, "CHANGELOG.md");
    const changelog = existsSync(changelogPath) ? readText(changelogPath).replace(/\r\n/g, "\n") : "";
    const notes = (version) => {
      const section = changelog.split(/^## /m).find((s) => new RegExp(`^\\[?v?${version.replace(/\./g, "\\.")}(?![\\d.])`).test(s));
      return section ? stripMarkdown(section.split("\n").slice(1).join("\n")).slice(0, 300) : "";
    };
    let previous;
    const found = [];
    const log = git("log", "--reverse", "--format=%H%x09%cs%x09%s", "--", manifest);
    for (const line of log ? log.split("\n") : []) {
      const [sha, date, subject] = line.split("\t");
      let version;
      try {
        version = JSON.parse(git("show", `${sha}:${manifest}`)).version;
      } catch {
        continue;
      }
      if (!version || version === previous) continue;
      previous = version;
      found.push({ plugin: plugin.name, displayName: plugin.displayName, version, date, summary: notes(version) || subject });
    }
    return found.reverse();
  };

  for (const listed of marketplace.plugins ?? []) {
    if (!listed?.name) {
      warn("marketplace entry without a name skipped");
      continue;
    }
    const local = typeof listed.source === "string";
    const rel = local ? listed.source.replace(/^\.\//, "").replace(/\/$/, "") : null;
    const dir = local ? join(root, rel) : null;
    if (local && !existsSync(dir)) {
      warn(`plugin ${listed.name}: ${listed.source} does not exist`);
      continue;
    }
    const manifest = (local && readJson(join(dir, ".claude-plugin", "plugin.json"))) || {};
    const readmePath = local ? join(dir, "README.md") : null;
    const readme = readmePath && existsSync(readmePath) ? readText(readmePath) : "";
    const author = manifest.author ?? listed.author;
    const source = local ? "path" : (listed.source?.source ?? "unknown");
    const pluginUrl = local
      ? `${repoUrl}/tree/${branch}/${rel}`
      : listed.source?.url || (listed.source?.repo ? `https://github.com/${listed.source.repo}` : repoUrl);
    const updated = local ? git("log", "-1", "--format=%cs", "--", rel) : "";

    const plugin = {
      id: `plugin:${listed.name}`,
      kind: "plugin",
      name: listed.name,
      displayName: manifest.displayName || listed.displayName || listed.name,
      description: manifest.description || listed.description || "",
      plugin: listed.name,
      keywords: [...new Set([...toList(manifest.keywords), ...toList(listed.tags)])],
      author: (typeof author === "string" ? author : author?.name) || "Unknown",
      version: manifest.version || listed.version || "",
      updated,
      githubUrl: pluginUrl,
      sourceType: source,
      dependencies: (manifest.dependencies ?? listed.dependencies ?? []).map((d) => (typeof d === "string" ? d : d.name)).filter(Boolean),
    };
    plugin.health = [
      !plugin.description && "no description",
      local && !readme && "no README",
      !plugin.keywords.length && "no keywords",
      !plugin.version && "no version",
    ].filter(Boolean);
    add(plugin, readme);
    if (!local) continue;
    releases.push(...releasesFor(plugin, rel));

    const sub = (kind, name, fields, body, file) =>
      add(
        {
          id: `${kind}:${plugin.name}/${name}`,
          kind,
          name,
          displayName: fields.displayName || name,
          description: fields.description || "",
          plugin: plugin.name,
          keywords: plugin.keywords,
          author: plugin.author,
          version: plugin.version,
          updated,
          githubUrl: `${repoUrl}/blob/${branch}/${rel}/${file}`,
          ...(fields.invocation && { invocation: fields.invocation }),
          ...(fields.tools?.length && { tools: fields.tools }),
          ...(fields.model && { model: fields.model }),
        },
        body,
      );

    const markdown = (kind, file, fallbackName) => {
      try {
        const { data, body } = parseFrontmatter(readText(join(dir, file)));
        const name = kind === "command" ? fallbackName : data.name || fallbackName;
        const invocation = kind === "agent" ? `${plugin.name}:${name}` : `/${plugin.name}:${name}`;
        const tools = toList(data.tools ?? data["allowed-tools"]);
        sub(kind, name, { description: data.description, invocation, tools, model: data.model }, body, file);
      } catch (error) {
        warn(`${rel}/${file}: ${error.message}`);
      }
    };

    for (const d of list(join(dir, "skills"))) {
      if (d.isDirectory() && existsSync(join(dir, "skills", d.name, "SKILL.md"))) markdown("skill", `skills/${d.name}/SKILL.md`, d.name);
    }
    for (const [folder, kind] of [["agents", "agent"], ["commands", "command"]]) {
      for (const f of list(join(dir, folder))) {
        if (f.isFile() && f.name.endsWith(".md")) markdown(kind, `${folder}/${f.name}`, f.name.slice(0, -3));
      }
    }

    const hooks = readJson(join(dir, "hooks", "hooks.json"))?.hooks ?? {};
    for (const [event, matchers] of Object.entries(hooks)) {
      const commands = [matchers].flat().flatMap((m) => (m?.hooks ?? []).map((h) => `- ${m.matcher ? `\`${m.matcher}\`: ` : ""}\`${h.command ?? h.prompt ?? h.type}\``));
      sub("hook", event, { description: `Runs on the ${event} event` }, commands.join("\n"), "hooks/hooks.json");
    }

    const mcpFile = existsSync(join(dir, ".mcp.json")) ? ".mcp.json" : ".claude-plugin/plugin.json";
    const mcp = mcpFile === ".mcp.json" ? readJson(join(dir, mcpFile)) : manifest;
    const servers = mcp?.mcpServers ?? (mcpFile === ".mcp.json" ? mcp : null);
    for (const [name, config] of Object.entries(typeof servers === "object" && servers ? servers : {})) {
      const target = config?.url ?? [config?.command, ...(config?.args ?? [])].filter(Boolean).join(" ");
      sub("mcp", name, { description: `MCP server: ${target}` }, `\`\`\`\n${target}\n\`\`\``, mcpFile);
    }
  }

  releases.sort((a, b) => b.date.localeCompare(a.date) || a.plugin.localeCompare(b.plugin));

  const ids = new Set(entries.map((e) => e.id));
  const collections = (readJson(collectionsFile)?.collections ?? []).map((c) => ({
    ...c,
    items: (c.items ?? []).filter((id) => ids.has(id) || (warn(`collection ${c.id}: unknown id ${id}`), false)),
  }));

  const index = {
    marketplace: { name: marketplace.name, description: marketplace.description ?? "", repo: slug, repoUrl },
    entries,
    releases,
    collections,
  };
  writeFileSync(join(out, "data", "index.json"), JSON.stringify(index));

  const items = releases.map((r) => ({
    id: `${r.plugin}@${r.version}`,
    url: `${siteUrl}#/plugin/${encodeURIComponent(r.plugin)}`,
    title: `${r.displayName} ${r.version}`,
    content_text: r.summary,
    date_published: `${r.date}T00:00:00Z`,
  }));
  const title = `${marketplace.name} marketplace releases`;
  writeFileSync(
    join(out, "feed.json"),
    JSON.stringify({ version: "https://jsonfeed.org/version/1.1", title, home_page_url: siteUrl, feed_url: `${siteUrl}feed.json`, items }, null, 2),
  );
  writeFileSync(
    join(out, "feed.xml"),
    `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0"><channel><title>${xmlEscape(title)}</title><link>${xmlEscape(siteUrl)}</link><description>${xmlEscape(title)}</description>\n` +
      items
        .map((i) => `<item><title>${xmlEscape(i.title)}</title><link>${xmlEscape(i.url)}</link><guid isPermaLink="false">${xmlEscape(i.id)}</guid><pubDate>${new Date(i.date_published).toUTCString()}</pubDate><description>${xmlEscape(i.content_text)}</description></item>`)
        .join("\n") +
      "\n</channel></rss>\n",
  );

  return { index, warnings };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const arg = (name, fallback) => {
    const i = process.argv.indexOf(name);
    return i > -1 ? resolve(process.argv[i + 1]) : fallback;
  };
  const { index, warnings } = build({ root: arg("--root", resolve(SITE_DIR, "..")), out: arg("--out", join(SITE_DIR, "public")) });
  for (const w of warnings) console.log(`warning: ${w}`);
  console.log(`index built: ${index.entries.length} entries, ${index.releases.length} releases`);
}
