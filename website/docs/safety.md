---
title: Safety
description: What Sitetrail will and will not do on your site, and why it is safe to run on production.
---
# Safety

> **Warning:** Only scan sites you own or are allowed to test. Sitetrail visits many pages and fills in forms. On someone else's site, that is not your call to make.

## What it respects

- **robots.txt**, including `Crawl-delay`. If `robots.txt` cannot be read because of a server error, it scans nothing.
- **`noindex`** and **`nofollow`**, in meta tags and in the `X-Robots-Tag` header.
- **Your server**: a limited number of pages (`--max-pages`), a few at a time (`--concurrency`), spaced out.

## What it never does

- Send a form, unless you pass [`--allow-submit`](staging.md). Search is the only exception.
- Click a button that pays or confirms an order, even with `--allow-submit`.
- Follow logout, delete or unsubscribe links.
- Send anything about your site to NDSX or anyone else. It runs on your machine; the results stay in your output folder.

## How to recognise it

Sitetrail names itself in its user agent, so you can find its visits in your logs and analytics. Its form entries use `agent.test@example.com`.

## Is it safe on production?

Yes, with the defaults: it reads pages and fills forms without sending them, like a visitor who changes their mind. Keep `--allow-submit` for staging.
