#!/usr/bin/env node
import { resolve } from "node:path";
import { ChromiumProvider } from "./browser/browser";
import { HELP, parseCli } from "./cli-args";
import { ConsoleLogger } from "./core/logger";
import { fetchRobots } from "./core/robots";
import { PlaywrightCrawler } from "./crawl/crawler";
import { HeuristicDiscoverer } from "./discover/discoverer";
import { DEFAULT_EMITTERS } from "./emit/registry";
import { Pipeline } from "./pipeline";
import { DEFAULT_DETECTORS } from "./score/registry";
import { DetectorScorer } from "./score/scorer";
import { PlaywrightTracer } from "./trace/tracer";
import { USER_AGENT_TAG, VERSION } from "./version";

async function main(): Promise<number> {
  const cli = parseCli(process.argv.slice(2));
  if (cli.version) {
    console.log(VERSION);
    return 0;
  }
  if (cli.help || !cli.options) {
    console.log(HELP);
    return cli.help ? 0 : 1;
  }
  const options = cli.options;
  new URL(options.url);

  const logger = new ConsoleLogger(cli.quiet);
  logger.info(`Sitetrail ${VERSION} · ${options.url}`);
  logger.info("Only scan sites you own or are allowed to test.");

  const robots = await fetchRobots(new URL(options.url).origin, USER_AGENT_TAG, options.timeoutMs);
  if (robots.note) logger.warn(`${robots.note}; treating the whole site as disallowed (RFC 9309).`);

  const browser = await ChromiumProvider.launch({
    headed: options.headed,
    userAgentTag: USER_AGENT_TAG,
  });
  try {
    const pipeline = new Pipeline({
      crawler: new PlaywrightCrawler(browser, robots.policy, logger),
      discoverer: new HeuristicDiscoverer(),
      tracer: new PlaywrightTracer(browser, logger),
      scorer: new DetectorScorer(DEFAULT_DETECTORS),
      emitters: DEFAULT_EMITTERS,
      logger,
    });
    const { trail, files } = await pipeline.run(options, cli.outDir);
    if (cli.json) process.stdout.write(`${JSON.stringify(trail, null, 2)}\n`);
    const s = trail.score;
    process.stderr.write(
      `\nScore ${s.overall}/100 (structural ${s.structural}, visual ${s.visual}) · ${trail.flows.length} flows · ${trail.findings.length} issues · ${(trail.stats.durationMs / 1000).toFixed(1)}s\n`,
    );
    process.stderr.write(
      `Report: ${resolve(cli.outDir, "report.html")} (+${files.length - 1} files)\n`,
    );
    if (cli.failUnder !== null && s.overall < cli.failUnder) {
      process.stderr.write(`Score is below --fail-under ${cli.failUnder}.\n`);
      return 1;
    }
    return 0;
  } finally {
    await browser.close();
  }
}

main().then(
  (code) => process.exit(code),
  (error: Error) => {
    process.stderr.write(`error: ${error.message}\n`);
    process.exit(2);
  },
);
