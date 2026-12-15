# 0009. Lightpanda for the crawl, Chromium for pixels

**Status:** Accepted · 2026-12-15

## Context
Most of a scan is spent loading pages to read their structure. Lightpanda is a headless browser
built for automation, without a rendering engine: it loads and scripts pages much faster than
Chromium and speaks CDP, so Playwright can drive it with `connectOverCDP`. It has no layout and
no screenshots, so it cannot check what a pixel agent sees, and cannot replay flows reliably.

## Decision
- `--engine auto` (default): crawl with Lightpanda when its binary is found (`$LIGHTPANDA_BIN`
  or `PATH`), otherwise with Chromium. `--engine lightpanda` requires it; `--engine chromium`
  never uses it.
- Engines sit behind `BrowserProvider`, which declares `rendersLayout`. Snapshots record
  `layout`; visual detectors skip pages without it.
- When the crawl has no layout, a `ChromiumVisualPass` renders the key pages (home and flow
  start pages) **in parallel with tracing**. Tracing always uses Chromium.
- The visual lens is defined on key pages for every engine (ADR 0006 addendum), so a scan with
  Lightpanda and a scan with Chromium give the same score.

## Consequences
- Faster scans on larger sites, with no new npm dependency: Lightpanda is optional.
- Two browser processes in `auto` mode.
- Structural checks on Lightpanda trust its CSS support for visibility; a hidden element it
  believes visible can produce a structural finding Chromium would skip.
