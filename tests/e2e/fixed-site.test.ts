import { afterAll, beforeAll, expect, test } from "bun:test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ChromiumProvider } from "../../src/browser/browser";
import { silentLogger } from "../../src/core/logger";
import { parseRobots } from "../../src/core/robots";
import { SitemapSeeds } from "../../src/core/sitemap";
import type { Trail } from "../../src/core/types";
import { PlaywrightCrawler } from "../../src/crawl/crawler";
import { HeuristicDiscoverer } from "../../src/discover/discoverer";
import { DEFAULT_EMITTERS } from "../../src/emit/registry";
import { Pipeline } from "../../src/pipeline";
import { DEFAULT_DETECTORS } from "../../src/score/registry";
import { DetectorScorer } from "../../src/score/scorer";
import { PlaywrightTracer } from "../../src/trace/tracer";
import { serveFixture } from "../helpers/server";

// The same site as tests/fixtures/site with every issue fixed: guards against false positives.
const server = serveFixture("site-fixed");
let browser: ChromiumProvider;
let trail: Trail;

beforeAll(async () => {
  browser = await ChromiumProvider.launch({ headed: false, userAgentTag: "Sitetrail/test" });
  const pipeline = new Pipeline({
    crawler: new PlaywrightCrawler(
      browser,
      parseRobots("User-agent: *\nDisallow: /private/\n"),
      silentLogger,
      0,
      new SitemapSeeds([], "Sitetrail/test", 5000),
    ),
    discoverer: new HeuristicDiscoverer(),
    tracer: new PlaywrightTracer(browser, silentLogger),
    scorer: new DetectorScorer(DEFAULT_DETECTORS),
    emitters: DEFAULT_EMITTERS,
    logger: silentLogger,
  });
  ({ trail } = await pipeline.run(
    {
      url: server.url,
      engine: "chromium",
      maxPages: 20,
      maxDepth: 4,
      concurrency: 4,
      timeoutMs: 10_000,
      allowSubmit: false,
      headed: false,
    },
    mkdtempSync(join(tmpdir(), "sitetrail-fixed-")),
  ));
}, 60_000);

afterAll(async () => {
  await browser?.close();
  server.stop();
});

test("the fixed site scores 100 with no findings", () => {
  expect(trail.findings.map((f) => `${f.rule} ${f.target?.css ?? ""}`)).toEqual([]);
  expect(trail.score.overall).toBe(100);
});

test("its flows are still found and traced by role", () => {
  expect(trail.flows.map((f) => f.kind).sort()).toContain("contact");
  for (const flow of trail.flows) {
    expect(flow.status).toBe("traced");
    expect(flow.steps.filter((s) => s.target).every((s) => s.locator === "role")).toBe(true);
  }
});
