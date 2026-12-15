import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ChromiumProvider } from "../../src/browser/browser";
import { silentLogger } from "../../src/core/logger";
import { parseRobots } from "../../src/core/robots";
import type { Trail } from "../../src/core/types";
import { PlaywrightCrawler } from "../../src/crawl/crawler";
import { HeuristicDiscoverer } from "../../src/discover/discoverer";
import { DEFAULT_EMITTERS } from "../../src/emit/registry";
import { Pipeline } from "../../src/pipeline";
import { DEFAULT_DETECTORS } from "../../src/score/registry";
import { DetectorScorer } from "../../src/score/scorer";
import { PlaywrightTracer } from "../../src/trace/tracer";
import { serveFixture } from "../helpers/server";

describe("pipeline on the fixture site", () => {
  const server = serveFixture();
  const outDir = mkdtempSync(join(tmpdir(), "sitetrail-"));
  let browser: ChromiumProvider;
  let trail: Trail;
  let files: string[];

  beforeAll(async () => {
    browser = await ChromiumProvider.launch({ headed: false, userAgentTag: "Sitetrail/test" });
    const robots = parseRobots(
      readFileSync(join(import.meta.dir, "../fixtures/site/robots.txt"), "utf8"),
    );
    const pipeline = new Pipeline({
      crawler: new PlaywrightCrawler(browser, robots, silentLogger, 0),
      discoverer: new HeuristicDiscoverer(),
      tracer: new PlaywrightTracer(browser, silentLogger),
      scorer: new DetectorScorer(DEFAULT_DETECTORS),
      emitters: DEFAULT_EMITTERS,
      logger: silentLogger,
    });
    ({ trail, files } = await pipeline.run(
      {
        url: server.url,
        engine: "chromium",
        maxPages: 20,
        maxDepth: 3,
        concurrency: 4,
        timeoutMs: 10_000,
        allowSubmit: false,
        headed: false,
      },
      outDir,
    ));
  }, 60_000);

  afterAll(async () => {
    await browser?.close();
    server.stop();
  });

  test("crawls the site but honors robots.txt", () => {
    const urls = trail.pages.map((p) => new URL(p.url).pathname).sort();
    expect(urls).toEqual([
      "/",
      "/contact.html",
      "/devis.html",
      "/login.html",
      "/services/cuisine.html",
    ]);
  });

  test("discovers the business flows", () => {
    expect(trail.flows.map((f) => f.kind).sort()).toEqual([
      "booking",
      "checkout",
      "contact",
      "login",
      "newsletter",
      "quote",
    ]);
  });

  test("traces the clean contact flow by role, without submitting", () => {
    const contact = trail.flows.find((f) => f.kind === "contact");
    expect(contact?.status).toBe("traced");
    const fills = contact?.steps.filter((s) => s.action === "fill") ?? [];
    expect(fills.map((s) => s.locator)).toEqual(["role", "role", "role"]);
    expect(fills.every((s) => s.performed)).toBe(true);
    const submit = contact?.steps.at(-1);
    expect(submit?.action).toBe("submit");
    expect(submit?.performed).toBe(false);
    expect(contact?.score.overall).toBeGreaterThanOrEqual(90);
  });

  test("finds every planted trap", () => {
    const rules = new Set(trail.findings.map((f) => f.rule));
    for (const rule of [
      "icon-only-control",
      "unnamed-control",
      "tiny-target",
      "non-semantic-clickable",
      "hover-only-menu",
      "captcha",
      "unlabeled-field",
      "placeholder-only-label",
      "occluded-target",
      "consent-wall",
      "no-semantic-locator",
    ]) {
      expect(rules.has(rule)).toBe(true);
    }
  });

  test("does not flag the clean contact page controls", () => {
    const onContact = trail.findings.filter(
      (f) => f.pages.length === 1 && f.url.endsWith("/contact.html"),
    );
    expect(onContact).toEqual([]);
  });

  test("writes every output", () => {
    for (const path of [
      "trail.json",
      "report.html",
      "agents.md",
      "skills/atelier-test/SKILL.md",
      "flows/contact.spec.ts",
    ]) {
      expect(files).toContain(path);
      expect(existsSync(join(outDir, path))).toBe(true);
    }
    const shot = trail.pages[0]?.screenshot?.path;
    expect(shot && existsSync(join(outDir, shot))).toBe(true);
    expect(JSON.parse(readFileSync(join(outDir, "trail.json"), "utf8")).version).toBe("0.1");
  });
});
