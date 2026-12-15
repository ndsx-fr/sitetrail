# Sitetrail: plan

> Turn any website into a trail AI agents can follow.

Status: planning · Owner: NDSX · Last updated: 2026-12-15

## 1. Why this exists

AI agents now use websites on behalf of people. OpenAI's Skydive (Dec 2026) watches the
screen and clicks through apps; browser agents read the DOM and the accessibility tree.
Most sites were built for humans only: icon-only buttons, hover-only menus, cookie walls,
modal traps, unlabeled fields. Agents fail on them, and the site owner never finds out.

Nobody gives a site owner a fast answer to two questions:

1. **What can an agent actually do on my site, step by step?**
2. **Where does it get stuck, and what is the fix?**

Sitetrail answers both from a URL, in about a minute, with no signup.

## 2. What success looks like

| Horizon | Signal |
|---|---|
| v0.1 | `npx sitetrail https://example.com` gives a useful report in under 60 s with no API key |
| Launch (v0.4) | Before/after video: an agent fails without the trail and succeeds with it |
| 3 months | 500 GitHub stars, 20 qualified leads in Kronos from report CTAs |
| 6 months | 10 paying NDSX customers on hosted monitoring or plugin packaging |

Kill or rethink if, 6 weeks after launch, fewer than 5 report readers have contacted NDSX.

## 3. Product shape: open core

| Free and open source (this repo) | Paid, run by NDSX |
|---|---|
| CLI: crawl, find flows, score, generate files | Hosted monitoring: flows re-run on a schedule and on deploy, alerts |
| Heuristic mode with no API key | Before/after verification videos with a computer-use agent |
| AI mode with your own model key | Packaging as a ChatGPT plugin (skills + MCP server) |
| HTML report with an NDSX call to action | Applying the fixes (NDSX custom development) |

The CLI has to be good on its own. Every report ends with one line pointing to ndsx.fr, and
nothing more pushy than that.

## 4. How it works

```
URL ──> 1 Crawl ──> 2 Discover flows ──> 3 Trace ──> 4 Score ──> trail.json ──> 5 Emit
                                                                                ├─ report.html
                                                                                ├─ skills/<site>/SKILL.md
                                                                                ├─ agents.md
                                                                                └─ flows/*.spec.ts
```

### 4.1 Crawl
- Playwright (Chromium), same origin only, honors `robots.txt`, page and depth limits,
  polite rate limit, a clear `User-Agent` that names Sitetrail.
- For each page, record: URL, title, accessibility tree, interactive elements (role,
  accessible name, visible text, bounding box, visibility), forms and their fields, and a
  screenshot.
- Dismiss common cookie banners the way a user would (click "accept" or "reject"), and
  report the banner as a finding.

### 4.2 Discover flows
Find the flows that matter to the business: contact, quote request, booking, search,
add to cart and checkout, signup and login, newsletter.

- **Heuristic mode (default, no key):** form shapes (email plus message means contact),
  a FR/EN intent vocabulary ("réserver", "devis", "book", "add to cart"), and URL patterns
  (`/contact`, `/checkout`).
- **AI mode (`--ai`, your own key):** a model reads page summaries and proposes flows as
  `{ goal, startUrl, successSignal }`. The model provider sits behind one small interface.

### 4.3 Trace
Replay each flow in a fresh browser and record every step as `{ action, target, value,
url, screenshot }`. Targets are stored the way agents find them: role plus accessible
name first, visible text second, CSS selector only as a fallback.

**Safe by default:** test data is clearly fake, and the tracer **stops before the final
irreversible step** (submit, pay, book). It records that step without performing it.
`--allow-submit` exists for staging environments the user controls.

### 4.4 Score
Score each flow and the site from 0 to 100 with two lenses, because agents see sites in
two ways:

| Lens | Simulates | Example checks |
|---|---|---|
| Structural | DOM and accessibility-tree agents | missing accessible names, unlabeled inputs, `div` buttons, focus traps |
| Visual | Pixel agents such as Skydive | icon-only buttons, hover-only menus, off-screen or tiny targets, overlays covering the target, CAPTCHA |

Every finding has a stable id (for example `icon-only-button`), a severity, the element
and screenshot, and a concrete fix. These ids become the shared vocabulary of reports,
docs and the hosted product.

### 4.5 `trail.json`: the core
Everything above writes one versioned file, `trail.json` (JSON Schema published in the
repo). Every output is generated from it and nothing else. This keeps generators simple
and testable, lets the hosted product diff trails over time, and makes the format
something other tools can adopt.

### 4.6 Emit
| File | For | Notes |
|---|---|---|
| `report.html` | The site owner | Score, findings with screenshots, fixes. Self-contained, shareable. |
| `skills/<site>/SKILL.md` | ChatGPT and Codex users | A skill describing how to complete each flow on the site. Works today. |
| `agents.md` | The site to publish | Plain-language map of flows for agents that read pages. **Not read by pixel agents like Skydive**: the report says so. |
| `flows/*.spec.ts` | Developers and CI | Playwright tests that fail when a flow breaks. Basis of monitoring. |

### 4.7 Verify (later, hosted)
Run a computer-use agent on each flow twice, without and with the trail, several times
each, and report success rates with recorded video. This is the launch demo and the main
paid feature.

## 5. Tech choices

| Area | Choice | Why |
|---|---|---|
| Runtime | Bun + TypeScript | Same as Kronos; fast startup for `npx`/`bunx` |
| Browser | Playwright | Accessibility snapshots, screenshots, reliable tracing |
| Distribution | npm package `sitetrail` (name free as of 2026-12-15) | `npx sitetrail <url>` |
| Validation | JSON Schema for `trail.json` | One contract between all stages |
| Models | Optional, behind a provider interface | Works with no key; no lock-in |
| License | MIT | Maximum adoption for an open-core lead generator |

## 6. Quality and tests

- `tests/fixtures/site/`: a small local site with known traps (icon-only button,
  hover-only menu, cookie wall, unlabeled form, CAPTCHA placeholder, modal trap) and one
  clean flow. Every detector is tested against it.
- Unit tests per detector and per heuristic.
- Golden tests: fixture site → expected `trail.json` → expected emitted files.
- CI on GitHub Actions: typecheck, lint, tests.

## 7. Milestones

| Version | Scope | Done when |
|---|---|---|
| **M0** (this week) | Repo, plan, `trail.json` schema draft, fixture site | Schema reviewed, fixture runs locally |
| **v0.1** | Crawl, heuristic flow discovery, structural score, `report.html` | Report in < 60 s on 10 real sites, no API key |
| **v0.2** | Tracer (safe mode), visual lens, `SKILL.md`, `agents.md`, Playwright specs | Generated skill completes a flow in ChatGPT on 3 real sites |
| **v0.3** | AI mode for discovery and tracing | Finds flows heuristics miss on 5 of 10 test sites |
| **v0.4: launch** | Before/after verification, demo video, docs | Public launch (see 8) |
| **Hosted** | NDSX monitoring, plugin packaging, catalog entries on ndsx.fr | First paying customer |

## 8. Launch

1. Run Sitetrail on 20 well-known sites (10 French SMBs, 10 international e-commerce) and
   publish "State of Agent-Readiness" on ndsx.fr, FR and EN, with the funniest failures.
2. Short before/after videos on LinkedIn and X.
3. Show HN, then Product Hunt.
4. Each audited company gets its own report by email with an offer for an NDSX audit.

## 9. Risks

| Risk | Mitigation |
|---|---|
| Agents change fast and fixes go stale | That is the reason for monitoring; findings are versioned |
| No standard says agents read `agents.md` | Say it plainly; the skill and the tests are useful regardless |
| Scans with side effects on real sites | Safe mode by default, stop before irreversible steps, `--allow-submit` only for staging |
| Being seen as a scraper | Same origin, `robots.txt`, rate limit, honest `User-Agent`, no CAPTCHA bypass ever |
| A big testing vendor ships the same | Ship first, own the vocabulary (finding ids, `trail.json`), stay open source |
| Solo bandwidth | Heuristics before AI, one emitter at a time, no hosted work before v0.4 |

## 10. Open questions

- GitHub organization name (`ndsx` is taken by a dormant user account).
- Public from day one, or private until v0.1?
- Should `agents.md` follow an existing convention if one emerges, rather than our own?
