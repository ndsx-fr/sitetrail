import { join } from "node:path";
import type { BrowserProvider } from "../browser/browser";
import type { Logger } from "../core/logger";
import { RateLimiter } from "../core/pool";
import { PriorityQueue } from "../core/priority-queue";
import type { RobotsPolicy } from "../core/robots";
import { NO_SEEDS, type SeedSource } from "../core/sitemap";
import type { ConsentInfo, PageSnapshot } from "../core/types";
import { normalizeUrl, urlPriority } from "../core/url";
import { LinkGraph } from "./link-graph";
import { dismissConsent, navigate, readPage } from "./page-reader";
import { hrefsInHtml } from "./raw-html";

export interface CrawlOptions {
  startUrl: string;
  maxPages: number;
  maxDepth: number;
  concurrency: number;
  timeoutMs: number;
  outDir: string;
}

export interface Crawler {
  /** Whether snapshots carry real layout (needed by the visual lens). */
  readonly rendersLayout: boolean;
  crawl(options: CrawlOptions): Promise<PageSnapshot[]>;
}

interface QueueItem {
  url: string;
  depth: number;
  priority: number;
}

/**
 * Crawls like a search engine: sitemap seeds plus links, robots.txt and meta robots honored,
 * redirects and canonicals folded into one page, and the link graph kept for later checks.
 */
export class PlaywrightCrawler implements Crawler {
  constructor(
    private readonly browser: BrowserProvider,
    private readonly robots: RobotsPolicy,
    private readonly logger: Logger,
    private readonly minIntervalMs = 100,
    private readonly seedSource: SeedSource = NO_SEEDS,
  ) {}

  get rendersLayout(): boolean {
    return this.browser.rendersLayout;
  }

  async crawl(options: CrawlOptions): Promise<PageSnapshot[]> {
    const origin = new URL(options.startUrl).origin;
    const start = normalizeUrl(options.startUrl, options.startUrl, origin);
    if (!start) throw new Error(`Invalid start URL: ${options.startUrl}`);
    if (!this.robots.isAllowed(start)) throw new Error(`robots.txt disallows ${start}`);

    const graph = new LinkGraph(start);
    const seen = new Set<string>();
    let order = 0;
    // insertion order breaks ties, so equal priorities stay breadth-first
    const queue = new PriorityQueue<QueueItem & { order: number }>(
      (item) => item.priority + item.order * 1e-9,
    );
    const enqueue = (url: string, depth: number) => {
      if (seen.has(url)) return;
      seen.add(url);
      if (!this.robots.isAllowed(url)) return;
      queue.push({ url, depth, priority: urlPriority(url, depth), order: order++ });
    };

    enqueue(start, 0);
    const seeds = (await this.seedSource.seeds(origin).catch(() => []))
      .map((seed) => normalizeUrl(seed, start, origin))
      .filter((url): url is string => url !== null);
    for (const url of seeds) graph.markInSitemap(url);
    if (seeds.length > 0) this.logger.info(`  sitemap: ${seeds.length} URL(s)`);
    // the home page is read alone first, as search engines do; sitemap pages follow it
    const releaseSeeds = () => {
      for (const url of seeds) enqueue(url, 1);
    };

    const snapshots = new Map<string, PageSnapshot>();
    const limiter = new RateLimiter(Math.max(this.minIntervalMs, this.robots.crawlDelayMs));
    const context = await this.browser.newContext({ blockMedia: this.browser.rendersLayout });
    let consent: ConsentInfo = { found: false, dismissed: false, text: "" };
    let inFlight = 0;
    let started = 0;
    let pageNumber = 0;

    const takeNext = (): QueueItem | undefined => {
      if (started >= options.maxPages) return undefined;
      const item = queue.pop();
      if (item) started++;
      return item;
    };

    const visit = async (item: QueueItem) => {
      const page = await context.newPage();
      try {
        await limiter.wait();
        const navigation = await navigate(page, item.url, options.timeoutMs);
        if (navigation.status >= 400) {
          graph.markBroken(item.url, navigation.status);
          this.logger.warn(`${item.url} returned ${navigation.status}`);
          return;
        }
        const finalUrl = normalizeUrl(page.url(), item.url, origin) ?? item.url;
        if (finalUrl !== item.url) {
          graph.alias(item.url, finalUrl);
          if (!this.claim(finalUrl, seen, snapshots)) return;
        }
        // once dismissed, the choice is stored in the shared context for every later page
        if (!consent.found) consent = await dismissConsent(page);
        const snapshot = await readPage(page, {
          consent,
          screenshotDir: join(options.outDir, "screens"),
          screenshotName: `page-${String(++pageNumber).padStart(3, "0")}`,
          layout: this.browser.rendersLayout,
          robotsHeader: navigation.robotsHeader,
        });
        snapshot.url = finalUrl;

        const links = uniqueInternal(snapshot.links, finalUrl, origin);
        if (navigation.html) {
          const served = new Set(uniqueInternal(hrefsInHtml(navigation.html), finalUrl, origin));
          snapshot.jsOnlyLinks = links.filter((url) => !served.has(url));
        }
        const canonical = normalizeUrl(snapshot.canonical, finalUrl, origin);
        if (canonical && canonical !== finalUrl && snapshots.has(canonical)) {
          graph.alias(finalUrl, canonical);
          this.logger.info(`  duplicate of ${canonical}: ${finalUrl}`);
        } else {
          snapshots.set(finalUrl, snapshot);
          this.logger.info(`  crawled ${finalUrl}`);
        }

        if (snapshot.robots.nofollow) return;
        for (const url of links) {
          graph.link(finalUrl, url);
          if (item.depth < options.maxDepth) enqueue(url, item.depth + 1);
        }
      } catch (error) {
        this.logger.warn(`could not read ${item.url}: ${(error as Error).message.split("\n")[0]}`);
      } finally {
        await page.close().catch(() => {});
        if (item.url === start) releaseSeeds();
      }
    };

    try {
      await new Promise<void>((resolve) => {
        const pump = () => {
          while (inFlight < options.concurrency) {
            const item = takeNext();
            if (!item) break;
            inFlight++;
            visit(item).finally(() => {
              inFlight--;
              pump();
            });
          }
          if (inFlight === 0) resolve();
        };
        pump();
      });
    } finally {
      await context.close().catch(() => {});
    }

    const pages = [...snapshots.values()];
    graph.annotate(pages, queue.size === 0);
    return pages.sort((a, b) =>
      a.url === start ? -1 : b.url === start ? 1 : a.url.localeCompare(b.url),
    );
  }

  /** A redirect target already crawled (or queued) is the same page: read it only once. */
  private claim(url: string, seen: Set<string>, snapshots: Map<string, PageSnapshot>): boolean {
    if (snapshots.has(url)) return false;
    const fresh = !seen.has(url);
    seen.add(url);
    return fresh;
  }
}

function uniqueInternal(hrefs: readonly string[], base: string, origin: string): string[] {
  const urls = new Set<string>();
  for (const href of hrefs) {
    const url = normalizeUrl(href, base, origin);
    if (url && url !== base) urls.add(url);
  }
  return [...urls];
}
