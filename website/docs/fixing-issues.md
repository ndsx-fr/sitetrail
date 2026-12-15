---
title: Fixing issues
description: A practical workflow to bring your score up, with the fixes that matter most.
---
# Fixing issues

## The loop

1. Scan: `npx sitetrail https://staging.your-site.com`
2. Pick the first critical issue in a flow.
3. Fix it, using the fix in the report or in [the checks reference](checks.md).
4. Scan again and check the issue is gone.
5. When the score is where you want it, add a [CI check](ci.md) so it stays there.

## The five fixes that matter most

Most low scores come from the same few problems.

### Label every field

```html
<!-- Before: the agent sees a box, not what to type in it -->
<input type="email" placeholder="Email">

<!-- After -->
<label for="email">Email</label>
<input id="email" type="email" name="email" autocomplete="email">
```

### Name every button and link

```html
<!-- Before -->
<button><svg>…</svg></button>

<!-- After -->
<button aria-label="Open the menu"><svg aria-hidden="true">…</svg></button>
```

### Use real buttons and links

```html
<!-- Before -->
<div class="btn" onclick="send()">Send</div>

<!-- After -->
<button type="submit">Send</button>
```

### Put links in the HTML

Agents that fetch pages without running JavaScript only see the links in the HTML your server sends. Render your menu on the server. See [`js-only-links`](checks.md#js-only-links).

### Let agents past the cookie banner

A banner that covers the page with no clear button stops pixel agents. Give it a visible "Accept" and "Reject" button. See [`consent-wall`](checks.md#consent-wall).

## Check one page quickly

To check a fix on one page without crawling everything, start from that page and keep the crawl small:

```sh
npx sitetrail https://staging.your-site.com/contact --max-pages 1
```

## When a check is wrong

Sitetrail uses heuristics and can be wrong. If an issue is not real, [open an issue](https://github.com/ndsx-fr/sitetrail/issues) with the URL (or a minimal HTML page) and what you expected.
