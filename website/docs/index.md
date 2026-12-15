---
title: Introduction
description: Sitetrail maps how AI agents use your website, scores how easy it is for them, and tells you what to fix.
---
# Sitetrail documentation

Sitetrail checks whether AI agents (ChatGPT agent, Skydive, Claude, Gemini and browser assistants) can actually use your website: find your pages, fill your contact form, book, sign up, or buy.

Run one command. You get a score out of 100, a report of what blocks agents and how to fix it, and the files agents need to use your site.

```sh
npx sitetrail https://your-site.com
```

> **Warning:** Only scan sites you own or are allowed to test. Sitetrail visits many pages and fills in forms.

## Who it is for

- **Business and site owners** who want to know if their clients' AI assistants can book, ask for a quote or buy on their site.
- **Agencies and developers** who build sites and want a check to run before launch and in CI.
- **E-commerce teams** who want to know if an agent can go from a product to the checkout.

## What you get

<div class="cards">
<a href="scoring/"><strong>A score out of 100</strong><span>Overall, plus one for agents that read code and one for agents that look at the screen.</span></a>
<a href="reading-the-report/"><strong>A report</strong><span>Every flow walked step by step, with screenshots and each issue explained.</span></a>
<a href="publishing/"><strong>Files for agents</strong><span>agents.md, a skill for ChatGPT and Codex, and Playwright tests.</span></a>
</div>

## Where to start

<div class="cards">
<a href="installation/"><strong>Installation</strong><span>Node, the browser, and optional Lightpanda.</span></a>
<a href="quick-start/"><strong>Quick start</strong><span>Your first scan in two minutes.</span></a>
<a href="checks/"><strong>All checks</strong><span>Every issue Sitetrail can find, with a before and after.</span></a>
<a href="ci/"><strong>Use it in CI</strong><span>Fail a build when agents can no longer use your site.</span></a>
</div>

> **Note:** These docs cover the next release (0.2): sitemaps, routes from the home page, shop checkouts and the crawl checks. Until it is out, `npx sitetrail` installs 0.1.1, which has the same commands and options.
