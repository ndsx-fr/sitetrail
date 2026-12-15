import { rm } from "node:fs/promises";
import type { Logger } from "./core/logger";
import { type RunOptions, TRAIL_VERSION, type Trail } from "./core/types";
import type { Crawler } from "./crawl/crawler";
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
    const { crawler, discoverer, tracer, scorer, emitters, logger } = this.stages;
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
    const traced = await tracer.trace(flows, pages, {
      allowSubmit: options.allowSubmit,
      concurrency: options.concurrency,
      timeoutMs: options.timeoutMs,
      outDir,
    });

    logger.info("4/4 Scoring and writing files…");
    const scored = scorer.score(pages, traced.flows, traced.findings);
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
      stats: { pages: pages.length, durationMs: Date.now() - startedAt },
      score: scored.score,
      pages: pages.map((p) => ({
        url: p.url,
        title: p.title,
        lang: p.lang,
        screenshot: p.screenshot,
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
