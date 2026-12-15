# 0008. Performance budget and how we meet it

**Status:** Accepted · 2026-12-15

## Context
A scan should feel instant on a small business site: under 30 seconds for 30 pages on a
laptop.

## Decision
- One browser, one context per stage, several pages in parallel through a bounded pool
  (`--concurrency`, default 4).
- One `page.evaluate` per page extracts everything detectors need.
- Media requests are aborted during the crawl; navigation waits for `domcontentloaded`, then
  for `load` only up to a short timeout.
- Screenshots are JPEG, capped in height.
- The crawl queue is prioritized: URLs that look like business flows (contact, quote, booking,
  cart, login) are visited first, so they are found even with a small page budget.

## Consequences
The page budget can stay small by default, which also keeps Sitetrail polite.
