import { afterAll, beforeAll, expect, test } from "bun:test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ChromiumProvider } from "../../src/browser/browser";
import { silentLogger } from "../../src/core/logger";
import { parseRobots } from "../../src/core/robots";
import { PlaywrightCrawler } from "../../src/crawl/crawler";
import { HeuristicDiscoverer } from "../../src/discover/discoverer";
import { PlaywrightTracer } from "../../src/trace/tracer";
import { serveFixture } from "../helpers/server";

const server = serveFixture("site-fixed");
let browser: ChromiumProvider;

beforeAll(async () => {
  browser = await ChromiumProvider.launch({ headed: false, userAgentTag: "Sitetrail/test" });
});

afterAll(async () => {
  await browser?.close();
  server.stop();
});

test("never pays, even with --allow-submit", async () => {
  const outDir = mkdtempSync(join(tmpdir(), "sitetrail-pay-"));
  const pages = await new PlaywrightCrawler(browser, parseRobots(""), silentLogger, 0).crawl({
    startUrl: server.url,
    maxPages: 20,
    maxDepth: 4,
    concurrency: 4,
    timeoutMs: 10_000,
    outDir,
  });
  const checkout = new HeuristicDiscoverer().discover(pages).filter((f) => f.kind === "checkout");
  expect(checkout).toHaveLength(1);
  const { flows } = await new PlaywrightTracer(browser, silentLogger).trace(checkout, pages, {
    allowSubmit: true,
    concurrency: 1,
    timeoutMs: 10_000,
    outDir,
  });
  const pay = flows[0]?.steps.at(-1);
  expect(pay?.action).toBe("submit");
  expect(pay?.performed).toBe(false);
  expect(pay?.note).toContain("never submitted");
}, 60_000);
