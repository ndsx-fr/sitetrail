import { type ChildProcess, spawn } from "node:child_process";
import { accessSync, constants } from "node:fs";
import { createServer } from "node:net";
import { delimiter, join } from "node:path";
import { type Browser, type BrowserContext, chromium } from "playwright";
import type { BrowserProvider } from "./browser";
import { applyRequestPolicy, type RequestPolicy } from "./request-policy";

/** Finds the Lightpanda binary: $LIGHTPANDA_BIN, then PATH. */
export function findLightpanda(env: NodeJS.ProcessEnv = process.env): string | null {
  const candidates = [
    env.LIGHTPANDA_BIN,
    ...(env.PATH ?? "").split(delimiter).map((dir) => join(dir, "lightpanda")),
  ];
  for (const candidate of candidates) {
    if (!candidate) continue;
    try {
      accessSync(candidate, constants.X_OK);
      return candidate;
    } catch {}
  }
  return null;
}

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.unref();
    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      server.close(() =>
        typeof address === "object" && address
          ? resolve(address.port)
          : reject(new Error("no port")),
      );
    });
  });
}

async function waitForCdp(port: number, timeoutMs: number): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/json/version`, {
        signal: AbortSignal.timeout(500),
      });
      if (res.ok) return;
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error("Lightpanda did not start in time");
}

/**
 * Lightpanda: a headless browser without rendering, several times faster than Chromium
 * for reading pages. It has no layout or screenshots, so it only serves the crawl and the
 * structural lens. See docs/adr/0009-lightpanda-engine.md.
 */
export class LightpandaProvider implements BrowserProvider {
  readonly name = "lightpanda";
  readonly rendersLayout = false;

  private constructor(
    private readonly browser: Browser,
    private readonly process: ChildProcess,
  ) {}

  static async launch(binary: string): Promise<LightpandaProvider> {
    const port = await freePort();
    const child = spawn(binary, ["serve", "--host", "127.0.0.1", "--port", String(port)], {
      stdio: "ignore",
    });
    try {
      await waitForCdp(port, 5000);
      const browser = await chromium.connectOverCDP(`ws://127.0.0.1:${port}`);
      return new LightpandaProvider(browser, child);
    } catch (error) {
      child.kill();
      throw error;
    }
  }

  async newContext(options: Partial<RequestPolicy> = {}): Promise<BrowserContext> {
    const context = await this.browser.newContext();
    if (options.blockMutations) {
      await applyRequestPolicy(context, { ...options, blockMedia: false });
    }
    return context;
  }

  async close(): Promise<void> {
    await this.browser.close().catch(() => {});
    this.process.kill();
  }
}
