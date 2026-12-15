/**
 * Builds the website into website/_site: the landing page as is, and the docs from
 * website/docs/*.md, each wrapped in the docs layout with sidebar, page contents,
 * previous/next links and a search index.
 *
 *   bun website/build.ts
 */
import { existsSync } from "node:fs";
import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { Marked, type Tokens } from "marked";

const ROOT = import.meta.dir;
const OUT = join(ROOT, "_site");
const REPO = "https://github.com/ndsx-fr/sitetrail";

interface NavPage {
  slug: string;
  file: string;
}
interface NavGroup {
  title: string;
  pages: NavPage[];
}

const page = (slug: string): NavPage => ({ slug, file: `${slug || "index"}.md` });

export const NAV: NavGroup[] = [
  {
    title: "Getting started",
    pages: [page(""), page("installation"), page("quick-start")],
  },
  {
    title: "Guides",
    pages: [
      page("reading-the-report"),
      page("fixing-issues"),
      page("shops"),
      page("ci"),
      page("staging"),
      page("lightpanda"),
      page("publishing"),
    ],
  },
  {
    title: "Reference",
    pages: [
      page("cli"),
      page("checks"),
      page("scoring"),
      page("output-files"),
      page("trail-json"),
    ],
  },
  {
    title: "Under the hood",
    pages: [page("how-it-works"), page("safety"), page("troubleshooting"), page("faq")],
  },
];

interface Doc extends NavPage {
  title: string;
  description: string;
  group: string;
  html: string;
  headings: { id: string; text: string; depth: number }[];
  text: string;
}

const escape = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const slugify = (s: string) =>
  s
    .toLowerCase()
    .replace(/<[^>]+>/g, "")
    .replace(/&[a-z]+;/g, "")
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-");

function frontMatter(source: string, file: string) {
  const match = /^---\n([\s\S]*?)\n---\n/.exec(source);
  if (!match) throw new Error(`${file}: missing front matter`);
  const meta: Record<string, string> = {};
  for (const line of match[1].split("\n")) {
    const i = line.indexOf(":");
    if (i > 0) meta[line.slice(0, i).trim()] = line.slice(i + 1).trim();
  }
  if (!meta.title || !meta.description) throw new Error(`${file}: title and description needed`);
  return { meta, body: source.slice(match[0].length) };
}

/** Links between docs are written as `cli.md#options` and served as `../cli/#options`. */
function docHref(href: string, fromSlug: string): string {
  const m = /^([a-z-]+)\.md(#.*)?$/.exec(href);
  if (!m) return href;
  const target = m[1] === "index" ? "" : m[1];
  const up = fromSlug ? "../" : "./";
  return `${up}${target ? `${target}/` : ""}${m[2] ?? ""}`;
}

function render(body: string, slug: string) {
  const headings: Doc["headings"] = [];
  const marked = new Marked({
    gfm: true,
    renderer: {
      heading({ tokens, depth }: Tokens.Heading) {
        const text = this.parser.parseInline(tokens);
        const id = slugify(text);
        if (depth === 2 || depth === 3) headings.push({ id, text, depth });
        if (depth === 1) return `<h1>${text}</h1>\n`;
        return `<h${depth} id="${id}"><a class="anchor" href="#${id}" aria-label="Link to this section">#</a>${text}</h${depth}>\n`;
      },
      code({ text, lang }: Tokens.Code) {
        const label = lang ? `<span class="lang">${escape(lang)}</span>` : "";
        return `<div class="codeblock">${label}<pre><code>${escape(text)}</code></pre></div>\n`;
      },
      link({ href, title, tokens }: Tokens.Link) {
        const text = this.parser.parseInline(tokens);
        const external = /^https?:/.test(href);
        const t = title ? ` title="${escape(title)}"` : "";
        return `<a href="${escape(docHref(href, slug))}"${t}${external ? ' rel="noopener"' : ""}>${text}</a>`;
      },
      blockquote({ tokens }: Tokens.Blockquote) {
        const inner = this.parser.parse(tokens);
        const kind = /^<p><strong>(Note|Tip|Warning)/.exec(inner)?.[1]?.toLowerCase() ?? "note";
        return `<aside class="callout ${kind}">${inner}</aside>\n`;
      },
      table(token: Tokens.Table) {
        const head = token.header
          .map((cell) => `<th>${this.parser.parseInline(cell.tokens)}</th>`)
          .join("");
        const rows = token.rows
          .map(
            (row) =>
              `<tr>${row.map((cell) => `<td>${this.parser.parseInline(cell.tokens)}</td>`).join("")}</tr>`,
          )
          .join("\n");
        return `<div class="table"><table><thead><tr>${head}</tr></thead><tbody>${rows}</tbody></table></div>\n`;
      },
    },
  });
  const html = marked.parse(body, { async: false }) as string;
  const text = html
    .replace(/<[^>]+>/g, " ")
    .replace(/&[a-z#0-9]+;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return { html, headings, text };
}

async function loadDocs(): Promise<Doc[]> {
  const docs: Doc[] = [];
  for (const group of NAV) {
    for (const p of group.pages) {
      const source = await readFile(join(ROOT, "docs", p.file), "utf8");
      const { meta, body } = frontMatter(source, p.file);
      docs.push({ ...p, title: meta.title, description: meta.description, group: group.title, ...render(body, p.slug) });
    }
  }
  return docs;
}

function sidebar(docs: Doc[], current: Doc, base: string): string {
  return NAV.map((group) => {
    const links = docs
      .filter((d) => d.group === group.title)
      .map((d) => {
        const here = d.slug === current.slug ? ' aria-current="page"' : "";
        return `<li><a href="${base}${d.slug ? `${d.slug}/` : ""}"${here}>${escape(d.title)}</a></li>`;
      })
      .join("");
    return `<p class="group">${group.title}</p><ul>${links}</ul>`;
  }).join("");
}

function layout(docs: Doc[], doc: Doc): string {
  const i = docs.indexOf(doc);
  const base = doc.slug ? "../" : "./";
  const root = `${base}../`;
  const href = (d: Doc) => `${base}${d.slug ? `${d.slug}/` : ""}`;
  const prev = docs[i - 1];
  const next = docs[i + 1];
  const pager = [
    prev
      ? `<a class="prev" href="${href(prev)}"><span>Previous</span>${escape(prev.title)}</a>`
      : "<span></span>",
    next ? `<a class="next" href="${href(next)}"><span>Next</span>${escape(next.title)}</a>` : "",
  ].join("");
  const onPage = doc.headings.length
    ? `<nav class="onpage" aria-label="On this page"><p>On this page</p><ul>${doc.headings
        .map((h) => `<li class="d${h.depth}"><a href="#${h.id}">${h.text.replace(/<[^>]+>/g, "")}</a></li>`)
        .join("")}</ul></nav>`
    : "";
  const title = doc.slug ? `${doc.title} · Sitetrail docs` : "Sitetrail docs";
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(title)}</title>
<meta name="description" content="${escape(doc.description)}">
<meta property="og:title" content="${escape(title)}">
<meta property="og:description" content="${escape(doc.description)}">
<link rel="canonical" href="https://ndsx-fr.github.io/sitetrail/docs/${doc.slug ? `${doc.slug}/` : ""}">
<link rel="icon" href="${root}logo.svg" type="image/svg+xml">
<link rel="stylesheet" href="${root}style.css">
<link rel="stylesheet" href="${root}docs.css">
<script src="${root}docs.js" defer></script>
</head>
<body class="docs-body" data-base="${base}">
<a class="skip" href="#content">Skip to content</a>
<header class="docs-top">
  <button class="menu" type="button" aria-expanded="false" aria-controls="sidebar">Menu</button>
  <a class="brand" href="${root}"><img src="${root}logo.svg" alt="">Sitetrail <span class="tag">Docs</span></a>
  <div class="search" role="search">
    <label class="visually-hidden" for="q">Search the docs</label>
    <input id="q" type="search" placeholder="Search the docs" autocomplete="off" aria-controls="results">
    <kbd>/</kbd>
    <ul id="results" class="results" hidden></ul>
  </div>
  <nav class="links" aria-label="Project">
    <a href="${REPO}">GitHub</a>
    <a href="https://www.npmjs.com/package/sitetrail">npm</a>
  </nav>
</header>
<div class="docs-shell">
  <nav id="sidebar" class="sidebar" aria-label="Documentation">${sidebar(docs, doc, base)}</nav>
  <main id="content" class="doc">
    <p class="crumb">${escape(doc.group)}</p>
    ${doc.html}
    <p class="edit"><a href="${REPO}/edit/main/website/docs/${doc.file}">Edit this page on GitHub</a></p>
    <nav class="pager" aria-label="Previous and next page">${pager}</nav>
  </main>
  ${onPage}
</div>
<footer class="docs-foot">
  MIT license · Made by <a href="https://ndsx.fr">NDSX</a> ·
  <a href="${REPO}/issues">Report a problem</a> ·
  <a href="${REPO}/blob/main/CHANGELOG.md">Changelog</a>
</footer>
</body>
</html>
`;
}

export async function build() {
  const docs = await loadDocs();
  await rm(OUT, { recursive: true, force: true });
  await mkdir(join(OUT, "docs"), { recursive: true });
  for (const file of ["index.html", "style.css", "docs.css", "docs.js", "logo.svg"]) {
    await cp(join(ROOT, file), join(OUT, file));
  }
  for (const doc of docs) {
    const dir = join(OUT, "docs", doc.slug);
    await mkdir(dir, { recursive: true });
    await writeFile(join(dir, "index.html"), layout(docs, doc));
  }
  const index = docs.map((d) => ({
    slug: d.slug,
    title: d.title,
    group: d.group,
    headings: d.headings.map((h) => ({ id: h.id, text: h.text.replace(/<[^>]+>/g, "") })),
    text: d.text.slice(0, 4000),
  }));
  await writeFile(join(OUT, "docs", "search.json"), JSON.stringify(index));
  await checkLinks(["index.html", ...docs.map((d) => join("docs", d.slug, "index.html"))]);
  return docs;
}

/** Fails the build on a link to a missing page or a missing #anchor, so CI catches them. */
async function checkLinks(files: string[]) {
  const broken: string[] = [];
  const ids = new Map<string, Set<string>>();
  const idsOf = async (file: string) => {
    if (!ids.has(file)) {
      const html = await readFile(file, "utf8");
      ids.set(file, new Set([...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1])));
    }
    return ids.get(file) as Set<string>;
  };
  for (const file of files) {
    const path = join(OUT, file);
    const html = await readFile(path, "utf8");
    for (const [, href] of html.matchAll(/href="([^"]+)"/g)) {
      if (/^(https?:|mailto:)/.test(href)) continue;
      const [target, hash] = href.split("#");
      let resolved = target ? resolve(dirname(path), target) : path;
      if (target.endsWith("/") || (target && !/\.[a-z]+$/.test(target))) resolved = join(resolved, "index.html");
      if (!existsSync(resolved)) broken.push(`${file}: ${href}`);
      else if (hash && resolved.endsWith(".html") && !(await idsOf(resolved)).has(hash)) {
        broken.push(`${file}: ${href} (no #${hash})`);
      }
    }
  }
  if (broken.length) throw new Error(`Broken links:\n  ${broken.join("\n  ")}`);
}

if (import.meta.main) {
  const docs = await build();
  console.log(`Built ${docs.length} docs pages into ${OUT}`);
}
