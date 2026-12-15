/** XML sitemaps (sitemaps.org), the way search engines seed a crawl. See docs/adr/0010. */

export interface SitemapContent {
  /** Page URLs from a <urlset>. */
  pages: string[];
  /** Child sitemap URLs from a <sitemapindex>. */
  sitemaps: string[];
}

const LOC = /<loc>\s*(?:<!\[CDATA\[)?\s*([^<\]]+?)\s*(?:\]\]>)?\s*<\/loc>/gi;

const decode = (value: string) =>
  value
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");

export function parseSitemap(xml: string): SitemapContent {
  const locs = [...xml.matchAll(LOC)].map((m) => decode(m[1] ?? ""));
  return /<sitemapindex[\s>]/i.test(xml)
    ? { pages: [], sitemaps: locs }
    : { pages: locs, sitemaps: [] };
}

/** Where crawl seeds come from. The crawler does not care whether it is a sitemap or a list. */
export interface SeedSource {
  seeds(origin: string): Promise<string[]>;
}

export const NO_SEEDS: SeedSource = { seeds: async () => [] };

/**
 * Reads the sitemaps declared in robots.txt, or /sitemap.xml when none is declared.
 * Follows sitemap indexes breadth-first, stays on the origin, and stops at `limit` URLs.
 */
export class SitemapSeeds implements SeedSource {
  constructor(
    private readonly declared: readonly string[],
    private readonly userAgent: string,
    private readonly timeoutMs: number,
    private readonly limit = 500,
    private readonly maxFiles = 10,
  ) {}

  async seeds(origin: string): Promise<string[]> {
    const queue = this.declared.length > 0 ? [...this.declared] : [`${origin}/sitemap.xml`];
    const visited = new Set<string>();
    const pages = new Set<string>();
    while (queue.length > 0 && visited.size < this.maxFiles && pages.size < this.limit) {
      const url = queue.shift() as string;
      if (visited.has(url) || !sameOrigin(url, origin)) continue;
      visited.add(url);
      const xml = await this.fetchText(url);
      if (!xml) continue;
      const content = parseSitemap(xml);
      queue.push(...content.sitemaps);
      for (const page of content.pages) {
        if (pages.size >= this.limit) break;
        if (sameOrigin(page, origin)) pages.add(page);
      }
    }
    return [...pages];
  }

  private async fetchText(url: string): Promise<string> {
    if (/\.gz$/i.test(url)) return "";
    try {
      const res = await fetch(url, {
        headers: { "user-agent": this.userAgent },
        signal: AbortSignal.timeout(this.timeoutMs),
        redirect: "follow",
      });
      return res.ok ? await res.text() : "";
    } catch {
      return "";
    }
  }
}

function sameOrigin(url: string, origin: string): boolean {
  try {
    return new URL(url).origin === origin;
  } catch {
    return false;
  }
}
