---
title: Scoring
description: How Sitetrail turns issues into a score out of 100, and what the structural and visual scores mean.
---
# Scoring

## Two kinds of agents, two scores

Agents use websites in two ways:

- **Structural**: agents that read the page code and accessibility tree. Most browser agents and assistants that fetch pages.
- **Visual**: agents that look at screenshots and click on pixels, like Skydive and other computer-use agents.

A site can be fine for one and broken for the other, so each has its own score. The **overall** score is the average of the two.

Visual checks run on the pages that matter most: the home page and the page where each flow starts.

## How points are taken off

Each score starts at 100. Every kind of issue (every [check](checks.md)) costs points by severity:

| Severity | Points for the first page | At most |
|---|---|---|
| Critical | 15 | 30 |
| Major | 7 | 14 |
| Minor | 3 | 6 |

The same issue on more pages costs more, but less each time: the first page costs the full amount, each extra page half as much as the one before, up to twice the amount. Fixing a problem in a shared template removes it everywhere, so it should not cost 30 times.

## Failed flows

If a flow cannot be finished, its score is capped at **40**. An agent that cannot send your contact form has failed, however clean the rest of the page is.

## Reading a score

| Score | What it means |
|---|---|
| 90 to 100 | Agents can use your site. Fix what remains when you can. |
| 60 to 89 | Agents get through, with trouble. Some will give up. |
| Under 60 | At least one important flow is likely blocked. |

## Is the score stable?

The same site gives the same score. Small changes between runs come from the site itself: content that changes, slow pages that time out, or a different page budget (`--max-pages`). Use the same options each time you compare.
