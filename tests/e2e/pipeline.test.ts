import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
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
      crawler: new PlaywrightCrawler(
        browser,
        robots,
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
    ({ trail, files } = await pipeline.run(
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
      "/ancienne-promo.html",
      "/boutique.html",
      "/commande.html",
      "/contact.html",
      "/devis.html",
      "/login.html",
      "/panier.html",
      "/services/cuisine.html",
      "/shop/chaise.html",
    ]);
  });

  test("seeds the crawl from the sitemap index and maps the link graph", () => {
    const byPath = new Map(trail.pages.map((p) => [new URL(p.url).pathname, p]));
    expect(byPath.get("/ancienne-promo.html")).toMatchObject({ inSitemap: true, inbound: 0 });
    expect(byPath.get("/")?.depth).toBe(0);
    expect(byPath.get("/shop/chaise.html")?.depth).toBe(2);
  });

  test("walks a purchase from the home page to the checkout form, never paying", () => {
    const checkout = trail.flows.find((f) => f.kind === "checkout");
    expect(checkout?.status).toBe("traced");
    expect(checkout?.route.map((r) => r.target.name)).toEqual(["Boutique", "Chaise en chêne"]);
    const clicks = checkout?.steps.filter((s) => s.action === "click").map((s) => s.target?.name);
    expect(clicks).toEqual([
      "Boutique",
      "Chaise en chêne",
      "Ajouter au panier",
      "Voir le panier",
      "Passer commande",
    ]);
    const fills = checkout?.steps.filter((s) => s.action === "fill") ?? [];
    expect(fills.length).toBe(5);
    expect(fills.every((s) => s.performed)).toBe(true);
    const pay = checkout?.steps.at(-1);
    expect(pay?.action).toBe("submit");
    expect(pay?.performed).toBe(false);
  });

  test("enters form flows by clicking from the home page", () => {
    const contact = trail.flows.find((f) => f.kind === "contact");
    expect(contact?.route.map((r) => r.target.name)).toEqual(["Contact"]);
    expect(contact?.steps[1]).toMatchObject({ action: "click", performed: true });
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
      "js-only-links",
      "broken-link",
      "orphan-page",
      "missing-product-data",
    ]) {
      expect([...rules]).toContain(rule);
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
    expect(JSON.parse(readFileSync(join(outDir, "trail.json"), "utf8")).version).toBe("0.2");
  });
});
