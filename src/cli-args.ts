import { resolve } from "node:path";
import { parseArgs } from "node:util";
import type { EngineName, RunOptions } from "./core/types";
import { VERSION } from "./version";

export const HELP = `sitetrail ${VERSION}
Map how AI agents use your website, and where they get stuck.

Usage: sitetrail <url> [options]

Options:
  -o, --out <dir>         Output directory (default: ./sitetrail-out)
      --max-pages <n>     Pages to crawl (default: 30)
      --max-depth <n>     Link depth from the start page (default: 4)
  -c, --concurrency <n>   Pages in parallel (default: 4)
  -e, --engine <name>     auto, lightpanda or chromium (default: auto: Lightpanda for the
                          crawl when installed, Chromium for flows and visual checks)
      --timeout <ms>      Navigation timeout (default: 15000)
      --allow-submit      Perform final submit steps (only on staging sites you control)
      --fail-under <n>    Exit with code 1 if the overall score is below n (for CI)
      --json              Print trail.json to stdout
      --headed            Show the browser
  -q, --quiet             Only print warnings and the summary
  -h, --help              Show this help
  -v, --version           Show the version

Only scan sites you own or are allowed to test. Sitetrail crawls pages and fills forms
with fake data (it never submits by default). It honors robots.txt.
`;

function intOption(value: string | undefined, fallback: number, name: string): number {
  if (value === undefined) return fallback;
  const n = Number.parseInt(value, 10);
  if (!Number.isFinite(n) || n < 0) throw new Error(`--${name} must be a positive number`);
  return n;
}

export function parseCli(argv: string[]) {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      out: { type: "string", short: "o" },
      "max-pages": { type: "string" },
      "max-depth": { type: "string" },
      concurrency: { type: "string", short: "c" },
      engine: { type: "string", short: "e" },
      timeout: { type: "string" },
      "allow-submit": { type: "boolean", default: false },
      "fail-under": { type: "string" },
      json: { type: "boolean", default: false },
      headed: { type: "boolean", default: false },
      quiet: { type: "boolean", short: "q", default: false },
      help: { type: "boolean", short: "h", default: false },
      version: { type: "boolean", short: "v", default: false },
    },
  });
  const engine = (values.engine ?? "auto") as EngineName;
  if (!["auto", "chromium", "lightpanda"].includes(engine)) {
    throw new Error("--engine must be auto, lightpanda or chromium");
  }
  const raw = positionals[0];
  const url = raw && !/^https?:\/\//i.test(raw) ? `https://${raw}` : raw;
  const options: RunOptions | null = url
    ? {
        url,
        engine,
        maxPages: Math.max(1, intOption(values["max-pages"], 30, "max-pages")),
        maxDepth: intOption(values["max-depth"], 4, "max-depth"),
        concurrency: Math.max(1, Math.min(16, intOption(values.concurrency, 4, "concurrency"))),
        timeoutMs: Math.max(1000, intOption(values.timeout, 15_000, "timeout")),
        allowSubmit: values["allow-submit"],
        headed: values.headed,
      }
    : null;
  return {
    options,
    outDir: resolve(values.out ?? "sitetrail-out"),
    failUnder:
      values["fail-under"] === undefined ? null : intOption(values["fail-under"], 0, "fail-under"),
    json: values.json,
    quiet: values.quiet || values.json,
    help: values.help,
    version: values.version,
  };
}
