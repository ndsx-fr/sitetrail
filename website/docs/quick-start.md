---
title: Quick start
description: Run your first Sitetrail scan, read the score, and find the first thing to fix.
---
# Quick start

## 1. Scan your site

```sh
npx sitetrail https://your-site.com
```

You can leave out `https://`: `npx sitetrail your-site.com` works too.

While it runs, Sitetrail prints what it does: the pages it reads, the flows it finds, and each flow it walks. A small site takes 5 to 30 seconds.

## 2. Read the summary

When it finishes, the terminal prints the score:

```text
Score 85/100 (structural 78, visual 92) · 5 flows · 6 issues · 6.2s
Report: /path/to/sitetrail-out/report.html (+9 files)
```

- **85/100** is the overall score.
- **structural** is for agents that read your page code, **visual** for agents that look at the screen. See [scoring](scoring.md).
- **5 flows** are the things a client can do on your site that Sitetrail found and walked: contact, quote, booking, checkout…

## 3. Open the report

```sh
open sitetrail-out/report.html      # macOS
xdg-open sitetrail-out/report.html  # Linux
start sitetrail-out/report.html     # Windows
```

The report shows each flow step by step with screenshots, and every issue with how to fix it. See [reading the report](reading-the-report.md).

## 4. Fix the first issue

Start with **critical** issues inside a flow. They stop an agent from finishing what your client asked for. Every check has a before and after in [the checks reference](checks.md).

## 5. Scan again

Run the same command after your fix. The new score shows the effect right away.

## Next steps

- [Use it in CI](ci.md) so a redesign never breaks your forms for agents.
- [Publish the files for agents](publishing.md).
- [Scan a shop](shops.md) and its checkout.
