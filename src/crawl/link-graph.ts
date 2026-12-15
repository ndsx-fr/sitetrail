import type { PageSnapshot } from "../core/types";

/**
 * The site's internal link graph as the crawl saw it. Redirects and canonicals are aliases,
 * so a link to /old that redirects to /new counts as a link to /new.
 */
export class LinkGraph {
  private readonly edges = new Map<string, Set<string>>();
  private readonly aliases = new Map<string, string>();
  private readonly broken = new Map<string, number>();
  private readonly sitemap = new Set<string>();

  constructor(private readonly home: string) {}

  link(from: string, to: string): void {
    const targets = this.edges.get(from) ?? new Set<string>();
    targets.add(to);
    this.edges.set(from, targets);
  }

  alias(from: string, to: string): void {
    if (from !== to) this.aliases.set(from, to);
  }

  markBroken(url: string, status: number): void {
    this.broken.set(url, status);
  }

  markInSitemap(url: string): void {
    this.sitemap.add(url);
  }

  /** Fills depth, inbound links, sitemap membership and broken links on each page. */
  annotate(pages: PageSnapshot[], complete: boolean): void {
    const resolved = this.resolvedEdges();
    const depth = this.depths(resolved);
    const inbound = new Map<string, number>();
    for (const [from, targets] of resolved) {
      for (const to of targets) if (to !== from) inbound.set(to, (inbound.get(to) ?? 0) + 1);
    }
    const inSitemap = new Set([...this.sitemap].map((url) => this.resolve(url)));

    for (const page of pages) {
      page.graph = {
        depth: depth.get(page.url) ?? -1,
        inbound: inbound.get(page.url) ?? 0,
        inSitemap: inSitemap.has(page.url),
        complete,
      };
      page.brokenLinks = [...(this.edges.get(page.url) ?? [])].flatMap((to) => {
        const status = this.broken.get(to);
        return status === undefined ? [] : [{ url: to, status }];
      });
    }
  }

  private resolve(url: string): string {
    let current = url;
    for (let hops = 0; hops < 10; hops++) {
      const next = this.aliases.get(current);
      if (!next) return current;
      current = next;
    }
    return current;
  }

  private resolvedEdges(): Map<string, Set<string>> {
    const resolved = new Map<string, Set<string>>();
    for (const [from, targets] of this.edges) {
      const source = this.resolve(from);
      const set = resolved.get(source) ?? new Set<string>();
      for (const to of targets) set.add(this.resolve(to));
      resolved.set(source, set);
    }
    return resolved;
  }

  /** Breadth-first click depth from the home page. */
  private depths(edges: Map<string, Set<string>>): Map<string, number> {
    const home = this.resolve(this.home);
    const depth = new Map<string, number>([[home, 0]]);
    const queue = [home];
    while (queue.length > 0) {
      const current = queue.shift() as string;
      const next = (depth.get(current) ?? 0) + 1;
      for (const to of edges.get(current) ?? []) {
        if (depth.has(to)) continue;
        depth.set(to, next);
        queue.push(to);
      }
    }
    return depth;
  }
}
