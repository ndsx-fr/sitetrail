# 0010. Crawl like a search engine, trace like a visitor

**Status:** Accepted · 2026-12-15

## Context
Version 0.1 only followed links from the home page and opened each flow page directly. That
misses what search engines and agents actually run into: pages only the sitemap knows, links that
exist only after JavaScript runs, redirects and duplicate URLs, dead links, and the path a visitor
has to click through to reach a form or a checkout.

## Decision
**Crawl**
- Seeds come from the sitemaps declared in `robots.txt` (or `/sitemap.xml`), following sitemap
  indexes, same origin only, capped at 500 URLs. The home page is read first, alone.
- `noindex`/`nofollow` (meta robots and `X-Robots-Tag`) and `rel=nofollow|ugc|sponsored` links are
  honored. Redirects and `rel=canonical` fold duplicates into one page.
- The queue is a binary heap; analytics, ads and session-replay hosts are blocked in every context.
- The crawl keeps a link graph: click depth (breadth-first from home), inbound links, sitemap
  membership, broken internal links. The HTML the server sent is compared with the rendered
  links to find links that only exist after JavaScript runs.

**Trace**
- Every flow has a `route`: the shortest chain of visible, named links from home to its page.
  The tracer clicks along it, and reports `unusable-entry-link` when a hop does not lead on.
- A call to action that leads to a form continues into the form.
- E-commerce: a purchase starts on the first product page with an "add to cart" button, then
  goes cart → checkout form, filled with fake data. It never clicks payment or order
  confirmation and never submits a checkout form, even with `--allow-submit`.

**New checks:** `js-only-links`, `broken-link`, `orphan-page`, `deep-page` (more than 3 clicks,
cart and checkout pages excepted), `missing-product-data`, `no-path-to-checkout`,
`unusable-entry-link`.

## Consequences
- `trail.json` goes to version 0.2: pages carry `depth`, `inbound`, `inSitemap`, `noindex`;
  flows carry `route`.
- Default `--max-depth` goes from 3 to 4, the usual depth of a checkout page.
- Orphan checks are skipped when the crawl hits `--max-pages`, since the missing link could be
  on a page that was not read.
