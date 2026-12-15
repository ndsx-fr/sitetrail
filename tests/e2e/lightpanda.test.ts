import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ChromiumProvider } from "../../src/browser/browser";
import { findLightpanda, LightpandaProvider } from "../../src/browser/lightpanda";
import { silentLogger } from "../../src/core/logger";
import { parseRobots } from "../../src/core/robots";
import type { Trail } from "../../src/core/types";
import { PlaywrightCrawler } from "../../src/crawl/crawler";
import { ChromiumVisualPass } from "../../src/crawl/visual-pass";
import { HeuristicDiscoverer } from "../../src/discover/discoverer";
import { DEFAULT_EMITTERS } from "../../src/emit/registry";
import { Pipeline } from "../../src/pipeline";
import { DEFAULT_DETECTORS } from "../../src/score/registry";
import { DetectorScorer } from "../../src/score/scorer";
import { PlaywrightTracer } from "../../src/trace/tracer";
import { serveFixture } from "../helpers/server";

const binary = findLightpanda();

describe.skipIf(!binary)("pipeline with Lightpanda crawling", () => {
  const server = serveFixture();
  let chromium: ChromiumProvider;
  let lightpanda: LightpandaProvider;
  let trail: Trail;

  beforeAll(async () => {
    chromium = await ChromiumProvider.launch({ headed: false, userAgentTag: "Sitetrail/test" });
    lightpanda = await LightpandaProvider.launch(binary as string);
    const robots = parseRobots(
      readFileSync(join(import.meta.dir, "../fixtures/site/robots.txt"), "utf8"),
    );
    const pipeline = new Pipeline({
      crawler: new PlaywrightCrawler(lightpanda, robots, silentLogger, 0),
      visualPass: new ChromiumVisualPass(chromium, silentLogger),
      discoverer: new HeuristicDiscoverer(),
      tracer: new PlaywrightTracer(chromium, silentLogger),
      scorer: new DetectorScorer(DEFAULT_DETECTORS),
      emitters: DEFAULT_EMITTERS,
      logger: silentLogger,
    });
    ({ trail } = await pipeline.run(
      {
        url: server.url,
        engine: "lightpanda",
        maxPages: 20,
        maxDepth: 3,
        concurrency: 4,
        timeoutMs: 10_000,
        allowSubmit: false,
        headed: false,
      },
      mkdtempSync(join(tmpdir(), "sitetrail-lp-")),
    ));
  }, 60_000);

  afterAll(async () => {
    await lightpanda?.close();
    await chromium?.close();
    server.stop();
  });

  test("finds the same flows as Chromium", () => {
    expect(trail.stats.engine).toBe("lightpanda+chromium");
    expect(trail.flows.map((f) => f.kind).sort()).toEqual([
      "booking",
      "checkout",
      "contact",
      "login",
      "newsletter",
      "quote",
    ]);
  });

  test("keeps the visual lens on the pages that matter", () => {
    const rules = new Set(trail.findings.map((f) => f.rule));
    for (const rule of [
      "captcha",
      "icon-only-control",
      "hover-only-menu",
      "occluded-target",
      "unlabeled-field",
      "unnamed-control",
    ]) {
      expect(rules.has(rule)).toBe(true);
    }
    expect(trail.pages[0]?.screenshot).not.toBeNull();
  });
});
