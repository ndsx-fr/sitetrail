import { join } from "node:path";
import type { BrowserProvider } from "../browser/browser";
import type { Logger } from "../core/logger";
import { mapPool } from "../core/pool";
import type { PageSnapshot } from "../core/types";
import { dismissConsent, navigate, readPage } from "./page-reader";

export interface VisualPassOptions {
  concurrency: number;
  timeoutMs: number;
  outDir: string;
}

/** Re-reads pages with a rendering engine, for the visual lens. */
export interface VisualPass {
  read(urls: readonly string[], options: VisualPassOptions): Promise<PageSnapshot[]>;
}

export class ChromiumVisualPass implements VisualPass {
  constructor(
    private readonly browser: BrowserProvider,
    private readonly logger: Logger,
  ) {}

  async read(urls: readonly string[], options: VisualPassOptions): Promise<PageSnapshot[]> {
    const context = await this.browser.newContext({ blockMedia: true });
    try {
      const snapshots = await mapPool(urls, options.concurrency, async (url, index) => {
        const page = await context.newPage();
        try {
          const { robotsHeader } = await navigate(page, url, options.timeoutMs);
          const consent = await dismissConsent(page);
          const snapshot = await readPage(page, {
            consent,
            screenshotDir: join(options.outDir, "screens"),
            screenshotName: `visual-${String(index + 1).padStart(3, "0")}`,
            layout: true,
            robotsHeader,
          });
          snapshot.url = url;
          return snapshot;
        } catch (error) {
          this.logger.warn(
            `visual check failed for ${url}: ${(error as Error).message.split("\n")[0]}`,
          );
          return null;
        } finally {
          await page.close().catch(() => {});
        }
      });
      return snapshots.filter((s): s is PageSnapshot => s !== null);
    } finally {
      await context.close().catch(() => {});
    }
  }
}
