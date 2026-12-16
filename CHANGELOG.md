# Changelog

All notable changes. Versions follow [Semantic Versioning](https://semver.org); `trail.json` has
its own `version` field.

## [Unreleased]

## [0.2.1] - 2026-12-16

### Added
- Shop roles read from the platforms' own markup (Magento, WooCommerce, PrestaShop, Shopware,
  Salesforce SFRA, Shopify, Snipcart): add-to-cart, cart and checkout controls are found
  whatever their label.
- After adding to the cart, the journey follows what the click changed (a cart counter, a
  mini-cart that opened), then the links that belong to the cart page rather than to the site
  navigation, so custom routes in any language lead to the checkout.
- Each add-to-cart step records its evidence: the request it sent and the commerce events the
  page fired (GA4, Meta, TikTok, Pinterest, Klaviyo, Segment, WooCommerce, Magento, PrestaShop,
  SFRA), read even with trackers blocked.

### Changed
- In safe mode only the add-to-cart click may send a request, whatever endpoint the shop uses;
  payments and order placement stay blocked during it. Order endpoints of the common platforms
  (WooCommerce, Magento, BigCommerce, Shopware, SFRA, Medusa, Saleor, commercetools, Shopify
  checkout) are always blocked, and the browser payment sheet never opens.
- The product-page heuristic never takes a form asking for personal data as the add-to-cart.

### Fixed
- A cart journey found from the page structure stopped after adding to the cart when its label
  was not in the vocabulary.
- An add-to-cart button labelled "Buy" or "Acheter" was skipped as irreversible.

### Added
- Form fields are read through their `autocomplete` tokens first (`new-password`,
  `current-password`, `street-address`, `cc-number`...), whatever the page language: flow
  classification and fake data no longer depend on French or English labels alone.
- Check: `missing-autocomplete`, for personal-data fields an agent or a browser cannot autofill.
- Add-to-cart forms are recognized by their endpoint (`/cart/add`, `?add-to-cart=`) and by
  platform control names on hidden inputs and submit buttons (Shopify `id` + `add`,
  WooCommerce `add-to-cart`), not only by the button label.

### Changed
- Safe mode is enforced in the browser: requests that would change server state (POST, PUT,
  PATCH, DELETE from a page or script, anything to a payment provider) are aborted, whatever the
  button says. Reversible cart edits, GraphQL queries and hosted search stay allowed. The
  label check remains as a first hint.
- Payment fields are never filled, and a form holding one is never submitted in safe mode.

### Fixed
- Flows on client-side rendered sites (Nuxt, Next...): after a click changes the URL, the tracer
  waits for the new page to render before filling it, instead of acting on the page that is
  leaving.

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

[Unreleased]: https://github.com/ndsx-fr/sitetrail/compare/v0.2.1...HEAD
[0.2.1]: https://github.com/ndsx-fr/sitetrail/compare/v0.2.0...v0.2.1
[0.2.0]: https://github.com/ndsx-fr/sitetrail/compare/v0.1.1...v0.2.0
[0.1.1]: https://github.com/ndsx-fr/sitetrail/releases/tag/v0.1.1
[0.1.0]: https://github.com/ndsx-fr/sitetrail/releases/tag/v0.1.0
