import { join } from "node:path";
import type { BrowserProvider } from "../browser/browser";
import type { Logger } from "../core/logger";
import { RateLimiter } from "../core/pool";
import type { RobotsPolicy } from "../core/robots";
import type { ConsentInfo, PageSnapshot } from "../core/types";
import { normalizeUrl, urlPriority } from "../core/url";
import { dismissConsent, navigate, readPage } from "./page-reader";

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

/** Breadth-first, same-origin, prioritized crawl with a bounded worker pool. */
export class PlaywrightCrawler implements Crawler {
  constructor(
    private readonly browser: BrowserProvider,
    private readonly robots: RobotsPolicy,
    private readonly logger: Logger,
    private readonly minIntervalMs = 100,
  ) {}

  get rendersLayout(): boolean {
    return this.browser.rendersLayout;
  }

  async crawl(options: CrawlOptions): Promise<PageSnapshot[]> {
    const origin = new URL(options.startUrl).origin;
    const start = normalizeUrl(options.startUrl, options.startUrl, origin);
    if (!start) throw new Error(`Invalid start URL: ${options.startUrl}`);
    if (!this.robots.isAllowed(start)) throw new Error(`robots.txt disallows ${start}`);

    const seen = new Set<string>([start]);
    const queue: QueueItem[] = [{ url: start, depth: 0, priority: 0 }];
    const snapshots: PageSnapshot[] = [];
    const limiter = new RateLimiter(Math.max(this.minIntervalMs, this.robots.crawlDelayMs));
    const context = await this.browser.newContext({ blockMedia: this.browser.rendersLayout });
    let consent: ConsentInfo = { found: false, dismissed: false, text: "" };
    let consentChecked = false;
    let inFlight = 0;
    let started = 0;
    let pageNumber = 0;

    const takeNext = (): QueueItem | undefined => {
      if (queue.length === 0 || started >= options.maxPages) return undefined;
      queue.sort((a, b) => a.priority - b.priority);
      started++;
      return queue.shift();
    };

    const visit = async (item: QueueItem) => {
      const page = await context.newPage();
      try {
        await limiter.wait();
        const status = await navigate(page, item.url, options.timeoutMs);
        if (status >= 400) {
          this.logger.warn(`${item.url} returned ${status}`);
          return;
        }
        if (!consentChecked) {
          consentChecked = true;
          consent = await dismissConsent(page);
        }
        const snapshot = await readPage(page, {
          consent,
          screenshotDir: join(options.outDir, "screens"),
          screenshotName: `page-${String(++pageNumber).padStart(3, "0")}`,
          layout: this.browser.rendersLayout,
        });
        snapshot.url = item.url;
        snapshots.push(snapshot);
        this.logger.info(`  crawled ${item.url}`);
        if (item.depth >= options.maxDepth) return;
        for (const link of snapshot.links) {
          const url = normalizeUrl(link, item.url, origin);
          if (!url || seen.has(url)) continue;
          seen.add(url);
          if (!this.robots.isAllowed(url)) continue;
          queue.push({ url, depth: item.depth + 1, priority: urlPriority(url, item.depth + 1) });
        }
      } catch (error) {
        this.logger.warn(`could not read ${item.url}: ${(error as Error).message.split("\n")[0]}`);
      } finally {
        await page.close().catch(() => {});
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
    return snapshots.sort((a, b) =>
      a.url === start ? -1 : b.url === start ? 1 : a.url.localeCompare(b.url),
    );
  }
}
