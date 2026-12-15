# Changelog

All notable changes. Versions follow [Semantic Versioning](https://semver.org); `trail.json` has
its own `version` field.

## [Unreleased]

## [0.2.0] - 2026-12-15

### Added
- Sitemap seeds: `Sitemap:` lines in robots.txt, sitemap indexes, `/sitemap.xml`.
- Documentation site: guides, every check with a before and after, CLI and `trail.json` reference.
- `noindex`/`nofollow` (meta robots, `X-Robots-Tag`) and `rel=nofollow` are honored; redirects
  and `rel=canonical` fold duplicate URLs into one page.
- Link graph per page: click depth, inbound links, sitemap membership.
- Flows start on the home page and click along their route, like a visitor.
- E-commerce journey: product → add to cart → cart → checkout form, never paying.
- Checks: `js-only-links`, `broken-link`, `orphan-page`, `deep-page`, `missing-product-data`,
  `no-path-to-checkout`, `unusable-entry-link`.

### Changed
- `trail.json` version 0.2 (pages: `depth`, `inbound`, `inSitemap`, `noindex`; flows: `route`).
- Default `--max-depth` is 4.
- Analytics and ad trackers are blocked during scans; the crawl queue is a binary heap.
- Checkout forms are never submitted, even with `--allow-submit`.

## [0.1.1] - 2026-12-15

### Fixed
- The `sitetrail` command was missing from the npm package.

## [0.1.0] - 2026-12-15

First version: crawl, flow discovery, safe tracing, two-lens score, `report.html`,
`trail.json`, `agents.md`, `SKILL.md`, Playwright specs, Lightpanda engine.

[Unreleased]: https://github.com/ndsx-fr/sitetrail/compare/v0.2.0...HEAD
[0.2.0]: https://github.com/ndsx-fr/sitetrail/compare/v0.1.1...v0.2.0
[0.1.1]: https://github.com/ndsx-fr/sitetrail/releases/tag/v0.1.1
[0.1.0]: https://github.com/ndsx-fr/sitetrail/releases/tag/v0.1.0
