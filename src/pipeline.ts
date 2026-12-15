import { rm } from "node:fs/promises";
import { keyPageUrls } from "./core/key-pages";
import type { Logger } from "./core/logger";
import { type RunOptions, TRAIL_VERSION, type Trail } from "./core/types";
import type { Crawler } from "./crawl/crawler";
import type { VisualPass } from "./crawl/visual-pass";
import type { FlowDiscoverer } from "./discover/discoverer";
import { type Emitter, writeOutputs } from "./emit/emitter";
import type { Scorer } from "./score/scorer";
import type { FlowTracer } from "./trace/tracer";
import { VERSION } from "./version";

export interface PipelineStages {
  crawler: Crawler;
  discoverer: FlowDiscoverer;
  tracer: FlowTracer;
  scorer: Scorer;
  /** Needed when the crawler has no layout (Lightpanda): renders the pages that matter. */
  visualPass?: VisualPass;
  emitters: readonly Emitter[];
  logger: Logger;
}

export interface PipelineResult {
  trail: Trail;
  files: string[];
}

/** Crawl → discover → trace → score → trail.json → emit. See docs/adr/0004. */
export class Pipeline {
  constructor(private readonly stages: PipelineStages) {}

  async run(options: RunOptions, outDir: string): Promise<PipelineResult> {
    const { crawler, discoverer, tracer, scorer, visualPass, emitters, logger } = this.stages;
    const startedAt = Date.now();
    await rm(outDir, { recursive: true, force: true });

    logger.info("1/4 Crawling…");
    const pages = await crawler.crawl({
      startUrl: options.url,
      maxPages: options.maxPages,
      maxDepth: options.maxDepth,
      concurrency: options.concurrency,
      timeoutMs: options.timeoutMs,
      outDir,
    });
    if (pages.length === 0) throw new Error(`No page could be read at ${options.url}`);

    logger.info("2/4 Discovering flows…");
    const flows = discoverer.discover(pages);

    logger.info(`3/4 Tracing ${flows.length} flow(s)…`);
    const stageOptions = { concurrency: options.concurrency, timeoutMs: options.timeoutMs, outDir };
    // without layout, the home page and every flow page are rendered for the visual lens, while tracing runs
    const needVisual =
      crawler.rendersLayout || !visualPass ? [] : keyPageUrls(pages[0]?.url ?? options.url, flows);
    const [traced, rendered] = await Promise.all([
      tracer.trace(flows, pages, { ...stageOptions, allowSubmit: options.allowSubmit }),
      visualPass && needVisual.length > 0
        ? visualPass.read(needVisual, stageOptions)
        : Promise.resolve([]),
    ]);
    const byUrl = new Map(rendered.map((p) => [p.url, p]));
    // the rendered copy adds layout; link-graph facts only the crawl can know are kept
    const analyzed = pages.map((p) => {
      const render = byUrl.get(p.url);
      return render
        ? { ...render, graph: p.graph, jsOnlyLinks: p.jsOnlyLinks, brokenLinks: p.brokenLinks }
        : p;
    });

    logger.info("4/4 Scoring and writing files…");
    const scored = scorer.score(analyzed, traced.flows, traced.findings);
    const home = pages[0];
    const origin = new URL(options.url).origin;
    const { headed: _headed, ...recorded } = options;
    const trail: Trail = {
      $schema: "https://raw.githubusercontent.com/ndsx-fr/sitetrail/main/schema/trail.schema.json",
      version: TRAIL_VERSION,
      generatedAt: new Date().toISOString(),
      tool: { name: "sitetrail", version: VERSION },
      site: { origin, name: siteName(home?.title ?? "", origin) },
      options: recorded,
      stats: {
        pages: pages.length,
        durationMs: Date.now() - startedAt,
        engine: crawler.rendersLayout ? "chromium" : "lightpanda+chromium",
      },
      score: scored.score,
      pages: analyzed.map((p) => ({
        url: p.url,
        title: p.title,
        lang: p.lang,
        screenshot: p.screenshot,
        depth: p.graph.depth,
        inbound: p.graph.inbound,
        inSitemap: p.graph.inSitemap,
        noindex: p.robots.noindex,
      })),
      flows: scored.flows,
      findings: scored.findings,
    };
    const files = await writeOutputs(
      outDir,
      emitters.flatMap((e) => e.render(trail)),
    );
    return { trail, files };
  }
}

export function siteName(title: string, origin: string): string {
  const first = title.split(/\s[|–—·-]\s/)[0]?.trim();
  return first || new URL(origin).hostname.replace(/^www\./, "");
}
