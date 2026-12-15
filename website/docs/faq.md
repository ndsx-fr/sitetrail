---
title: FAQ
description: Common questions about Sitetrail, AI agents and what to do with the results.
---
# FAQ

## Will it send emails or create accounts on my site?

No. It fills in forms but does not send them unless you pass `--allow-submit`, and even then it never pays or confirms an order.

## Which agents does it check for?

Two kinds. Agents that read the page code (ChatGPT agent, Claude, Gemini and most browser assistants) are covered by the structural score. Agents that look at the screen and click, like Skydive and other computer-use agents, are covered by the visual score.

## Is this the same as an accessibility audit?

They overlap a lot: agents rely on the same labels, names and structure as screen readers. But Sitetrail also walks your flows from the home page, checks your crawl (links, sitemaps, depth) and your shop data, and scores for agents that click pixels. It is not a WCAG compliance audit.

## Is this the same as SEO?

They overlap on the crawl: broken links, orphan pages, deep pages and links that need JavaScript hurt both. Sitetrail adds what SEO tools do not check: whether an agent can actually fill your forms and reach your checkout.

## Can it scan a site behind a login?

Not yet. Scan the public part, or a staging copy without a login.

## Does it work on single-page apps?

Yes. Pages are rendered in a real browser. It will also tell you which links only exist after JavaScript runs, since agents that read HTML miss them.

## Does it send my data anywhere?

No. It runs on your machine and writes to your output folder. Nothing is sent to NDSX or anyone else.

## Is it free?

Yes, under the MIT license. The source is on [GitHub](https://github.com/ndsx-fr/sitetrail).

## My score is low. What now?

Fix the critical issues inside your flows first; they matter most. See [fixing issues](fixing-issues.md). If you would rather have it all done for you, [NDSX fixes every issue](https://ndsx.fr/services/preparation-agents-ia) and hands you the updated report.
