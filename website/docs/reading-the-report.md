---
title: Reading the report
description: What each part of report.html means, and how to decide what to fix first.
---
# Reading the report

`sitetrail-out/report.html` is a single file you can open offline, send to a colleague or attach to a ticket. It has three parts.

## The score

The overall score, with the structural and visual scores next to it. A score of 90 or more means agents can use your site without trouble. Under 60, at least one important flow is likely blocked. How it is computed is explained in [scoring](scoring.md).

## Your flows

A flow is something a client comes to do. For each flow the report shows:

- **The goal**, for example "Send a message through the contact form".
- **The route**: the links an agent clicks from the home page to reach the form, such as *Home > Services > Contact*.
- **Each step**: the field or button, the fake value used, and whether it worked.
- **How the element was found**: by its role and name, by its label, by its text, or only by its position in the page. Position only is fragile: the next redesign breaks it.
- **Where it got stuck**, with a screenshot.

Flow kinds Sitetrail looks for:

| Kind | Found from |
|---|---|
| `contact` | A form with a message field. |
| `quote` | A form or link about a quote or estimate. |
| `booking` | Booking, appointment or reservation links and forms. |
| `login`, `signup` | A password field, with or without a confirmation. |
| `newsletter` | A form with only an email field. |
| `search` | A search field. |
| `checkout` | Product > add to cart > cart > checkout form. See [shops](shops.md). |

## Issues

Every issue, most serious first. Each one says:

- **What is wrong** and why it matters to an agent.
- **Where**: the pages, and the element (its tag, text and selector).
- **How to fix it**.
- **The lens**: structural or visual.
- **Severity**: critical, major or minor.

## What to fix first

1. **Critical issues inside a flow.** An agent cannot finish the task.
2. **Major issues on the home page and flow pages.** Agents land there first.
3. **Crawl issues** (broken links, JavaScript-only links, deep pages). Agents cannot reach what they cannot find.
4. **Minor issues**, in any order.

See [fixing issues](fixing-issues.md) for a step-by-step way to work through them.
