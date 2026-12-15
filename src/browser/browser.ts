import { type Browser, type BrowserContext, chromium } from "playwright";

export const VIEWPORT = { width: 1280, height: 800 };

export interface BrowserProvider {
  readonly name: string;
  /** False for engines without rendering: no layout, no screenshots, no visual lens. */
  readonly rendersLayout: boolean;
  newContext(options?: { blockMedia?: boolean }): Promise<BrowserContext>;
  close(): Promise<void>;
}

export class ChromiumProvider implements BrowserProvider {
  readonly name = "chromium";
  readonly rendersLayout = true;

  private constructor(
    private readonly browser: Browser,
    private readonly userAgent: string,
  ) {}

  /** Uses the real Chrome user agent plus a tag that names Sitetrail. */
  static async launch(options: {
    headed: boolean;
    userAgentTag: string;
  }): Promise<ChromiumProvider> {
    try {
      const browser = await chromium.launch({ headless: !options.headed });
      const probe = await browser.newPage();
      const ua = await probe.evaluate(() => navigator.userAgent);
      await probe.close();
      return new ChromiumProvider(
        browser,
        `${ua.replace("HeadlessChrome", "Chrome")} ${options.userAgentTag}`,
      );
    } catch (error) {
      const message = (error as Error).message;
      if (/Executable doesn't exist|playwright install/i.test(message)) {
        throw new Error("Chromium is not installed. Run: npx playwright install chromium");
      }
      throw error;
    }
  }

  async newContext(options: { blockMedia?: boolean } = {}): Promise<BrowserContext> {
    const context = await this.browser.newContext({
      viewport: VIEWPORT,
      userAgent: this.userAgent,
      locale: "fr-FR",
      ignoreHTTPSErrors: true,
      serviceWorkers: "block",
    });
    if (options.blockMedia) {
      await context.route("**/*", (route) =>
        route.request().resourceType() === "media" ? route.abort() : route.continue(),
      );
    }
    return context;
  }

  async close(): Promise<void> {
    await this.browser.close();
  }
}
