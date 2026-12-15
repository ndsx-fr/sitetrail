---
title: Troubleshooting
description: Fixes for the problems you are most likely to hit when running Sitetrail.
---
# Troubleshooting

## "Executable doesn't exist"

Playwright's Chromium is not installed:

```sh
npx playwright install chromium
```

On Linux or in CI, use `npx playwright install --with-deps chromium`.

## It found fewer pages than my site has

- Raise `--max-pages` (default 30) and `--max-depth` (default 4).
- Check that the pages are in your sitemap, or linked from other pages.
- Pages blocked by `robots.txt`, `noindex` pages and `nofollow` links are skipped on purpose.
- If your menu is built by JavaScript, look for [`js-only-links`](checks.md#js-only-links) in the report.

## A flow is missing

Flows are found from the forms and buttons on your pages. If a form is not recognised, its fields probably have no labels: that is exactly what agents struggle with too. Add labels and scan again.

If the form is on a page Sitetrail did not reach, see the previous answer.

## The scan stops with "robots.txt"

Your `robots.txt` returned a server error (5xx), so Sitetrail does not know what it may read and stops. Fix the error, or check that the URL is right.

## Pages time out

The site is slow, or the server limits requests. Lower the pressure and wait longer:

```sh
npx sitetrail https://your-site.com --concurrency 2 --timeout 40000
```

## Lightpanda is not used

Check that `lightpanda` is on your `PATH`, or set `LIGHTPANDA_BIN`. Run with `--engine lightpanda` to see the error instead of falling back to Chromium. `--headed` always uses Chromium.

## The score changes between runs

Use the same options each time. Content that changes (news, stock), pages that time out, and a different `--max-pages` all change what is checked.

## Something else

[Open an issue](https://github.com/ndsx-fr/sitetrail/issues) with the command you ran, the output, and your Node version (`node --version`).
