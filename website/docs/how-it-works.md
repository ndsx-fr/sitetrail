---
title: How it works
description: What Sitetrail does during a scan, from robots.txt to the report.
---
# How it works

A scan has four stages. Each one hands its result to the next, and everything ends up in [`trail.json`](trail-json.md).

## 1. Crawl

Sitetrail reads your site the way a search engine does.

- **robots.txt first.** It reads the rules for its user agent, including `Crawl-delay` and `Sitemap:` lines. If `robots.txt` returns a server error, it stops: it cannot know what it may read.
- **Home page, then sitemaps.** It reads the start page alone first (to handle a cookie banner once), then adds up to 500 URLs from your sitemaps (sitemap indexes included, same site only).
- **Links, most important first.** It follows links in a priority order: pages closer to home and pages in your sitemap first.
- **Respects your directives.** `noindex` pages are read but not reported as pages, `nofollow` links are not followed, and URLs blocked by `robots.txt` are skipped.
- **One page, one URL.** Redirects and `rel=canonical` merge duplicate URLs, so `/quote?service=web` and `/quote` count as one page.
- **Light on your server.** Trackers and ads are blocked, requests are spaced out, and it stops at `--max-pages` or `--max-depth`.

While crawling it builds a link graph: how many clicks each page is from home, how many links point to it, which links are broken, and which pages are only in the sitemap. It also compares the HTML your server sends with the page after JavaScript, to find links that only exist in the browser.

## 2. Find flows

On the pages it read, Sitetrail looks for what a client comes to do: forms (contact, quote, booking, login, signup, newsletter, search, checkout) and calls to action ("Book a call", "Get a quote", "Add to cart"). It recognises English and French wording.

For each flow it finds the **route from the home page**: the shortest chain of named, visible links.

## 3. Walk each flow

In a real Chromium, Sitetrail does what an agent would:

1. Opens the home page.
2. Clicks along the route to the flow's page.
3. Fills each field with [fake data](staging.md#the-fake-data).
4. Stops before the final submit, unless you pass [`--allow-submit`](staging.md).

For each element it notes how it found it: by role and name, by label, by text, or only by CSS position. For shops it continues from the product to the cart and checkout. See [shops](shops.md).

## 4. Score and write files

Every page is checked against the [checks](checks.md). Visual checks run on the home page and the page where each flow starts. The issues give the [score](scoring.md), and the files are written: report, `agents.md`, skill, tests and `trail.json`.

## Engines

The crawl can run in [Lightpanda](lightpanda.md) (fast) or Chromium. Flows and screenshots always use Chromium, so scores are the same either way.

## Design decisions

The reasons behind these choices are written down as architecture decision records in the [repository](https://github.com/ndsx-fr/sitetrail/tree/main/docs/adr).
