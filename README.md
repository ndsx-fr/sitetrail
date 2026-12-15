# Sitetrail

[![CI](https://github.com/ndsx-fr/sitetrail/actions/workflows/ci.yml/badge.svg)](https://github.com/ndsx-fr/sitetrail/actions/workflows/ci.yml) [![npm](https://img.shields.io/npm/v/sitetrail)](https://www.npmjs.com/package/sitetrail) [![Website](https://img.shields.io/badge/site-ndsx--fr.github.io%2Fsitetrail-1f5a43)](https://ndsx-fr.github.io/sitetrail/)

**Map your website for the way your next customers will use it: through AI agents.**

People are starting to hand the mouse to an agent. "Book me a table", "ask this carpenter for a
quote", "order this again": agents like OpenAI Skydive, ChatGPT agent and Claude now click through
websites for their users. The UX of tomorrow is partly a UX for agents, and most sites were never
tested for it.

Sitetrail is for **business and site owners**. It opens your site in a real browser, finds the
flows that bring you customers (contact, quote, booking, checkout, signup), walks them like an
agent would, and gives you:

- an **agent-readiness score** from 0 to 100, seen through two lenses: agents that read the page
  and agents that look at the screen;
- every place an agent gets stuck, with a screenshot and a concrete fix;
- files that help agents succeed today.

```sh
npx playwright install chromium   # first run only
npx sitetrail https://your-site.com
```

```
Score 56/100 (structural 64, visual 47) · 6 flows · 11 issues · 1.3s
Report: ./sitetrail-out/report.html
```

> **Only scan sites you own or are allowed to test.** Sitetrail crawls pages and fills forms
> with fake data. Do not point it at other people's websites.

## What you get

| File | For |
|---|---|
| `report.html` | You: the score, your key flows step by step, and every issue with a fix. |
| `trail.json` | Tools: the full result, as a versioned format ([schema](schema/trail.schema.json)). |
| `agents.md` | Your site: a plain-language map of your flows to publish for page-reading agents. |
| `skills/<site>/SKILL.md` | ChatGPT / Codex users: a skill that teaches an agent to use your site. |
| `flows/*.spec.ts` | Developers: Playwright tests that fail when a flow breaks for agents. |

## What it checks

| Rule | Lens | What goes wrong for an agent |
|---|---|---|
| `unnamed-control` | structural | A button or link with no name: nothing to target. |
| `unlabeled-field` | structural | A field with no label: the agent guesses what to type. |
| `missing-autocomplete` | structural | A personal-data field (email, phone, name, address) with no `autocomplete` token: autofill and agents cannot fill it reliably. |
| `non-semantic-clickable` | structural | A clickable `div`: not seen as clickable. |
| `form-without-submit` | structural | No way to send the form. |
| `no-semantic-locator` | structural | Only findable by its position in the page. |
| `unreachable-field` | structural | A field the agent cannot find at all. |
| `missing-page-title`, `missing-lang` | structural | Pages that do not say what or which language they are. |
| `icon-only-control` | visual | An icon with no visible text: pixel agents must guess. |
| `occluded-target` | visual | A button covered by another element. |
| `blocked-interaction` | visual | A field or button that exists but cannot be used. |
| `hover-only-menu` | visual | Links that only appear on mouse hover. |
| `tiny-target` | visual | Targets too small to hit reliably. |
| `placeholder-only-label` | visual | Labels that vanish once the field is filled. |
| `captcha` | visual | A CAPTCHA blocks the flow. |
| `consent-wall` | visual | A cookie banner covers the page. |
| `js-only-links` | structural | Links that only exist after JavaScript runs: agents and fetchers that read raw HTML never see them. |
| `broken-link` | structural | An internal link that leads to an error page. |
| `orphan-page` | structural | In the sitemap, but no page links to it. |
| `deep-page` | structural | More than 3 clicks from the home page. |
| `missing-product-data` | structural | A product page without schema.org Product data (price, stock). |
| `no-path-to-checkout` | structural | After "add to cart", nothing leads to the checkout. |
| `unusable-entry-link` | structural | A link on the way to a flow cannot be followed. |

## How it explores your site

- **Like a search engine:** it reads your sitemaps and `robots.txt`, honors `noindex` and
  `nofollow`, folds redirects and duplicate URLs (`rel=canonical`) into one page, and maps how
  many clicks each page is from home.
- **Like a visitor:** each flow starts on the home page and clicks its way to the form, the way a
  person or an agent would. For shops, it walks product → add to cart → cart → checkout and fills
  the checkout form with fake data. It never pays or confirms an order.

## Before and after

| Site | Score | Issues |
| --- | --- | --- |
| Demo site (`tests/fixtures/site`) | 56/100 | 11 |
| Same site, fixed (`tests/fixtures/site-fixed`) | 100/100 | 0 |
| ndsx.fr | 100/100 | 0 |

## Fast: Lightpanda for the crawl

With [Lightpanda](https://lightpanda.io) on your PATH (or `LIGHTPANDA_BIN`), Sitetrail crawls and traces with it by default and uses Chromium only to render key pages for the visual lens. Force an engine with `--engine chromium` or `--engine lightpanda`. Scores are the same either way.

## Safe by default

- Stays on your domain, follows `robots.txt` (RFC 9309), limits pages, depth and speed, and names
  itself in its User-Agent.
- Fills forms with clearly fake data (`agent.test@example.com`, "please ignore").
- **Never performs the final step** (send, pay, book, sign up). It records it instead.
  `--allow-submit` exists for staging sites you control.

## Options

```
-o, --out <dir>         Output directory (default: ./sitetrail-out)
    --max-pages <n>     Pages to crawl (default: 30)
    --max-depth <n>     Link depth from the start page (default: 4)
-c, --concurrency <n>   Pages in parallel (default: 4)
    --timeout <ms>      Navigation timeout (default: 15000)
    --allow-submit      Perform final submit steps (staging only)
    --fail-under <n>    Exit 1 if the score is below n, for CI
    --json              Print trail.json to stdout
-e, --engine <name>     auto (default), lightpanda or chromium
    --headed            Show the browser
```

## How it works

```
URL → crawl → discover flows → trace (safe) → score (two lenses) → trail.json → report, agents.md, skill, specs
```

Every output is generated from `trail.json` and nothing else. Design decisions are recorded in
[docs/adr](docs/adr/README.md); the roadmap is in [PLAN.md](PLAN.md).

## Development

```sh
bun install
bunx playwright install chromium
bun run check     # typecheck + lint + tests (unit and end-to-end on a fixture site)
bun run dev -- http://localhost:3000
```

## Need the fixes done?

Sitetrail is free and open source. If you would rather have someone fix every issue for you,
[NDSX](https://ndsx.fr) offers an agent-readiness package.

## License

MIT © [NDSX](https://ndsx.fr)
