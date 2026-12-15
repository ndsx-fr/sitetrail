# 0006. Two-lens scoring with detectors as pure functions

**Status:** Accepted · 2026-12-15

## Context
Agents perceive sites two ways: structural agents read the DOM and accessibility tree;
pixel agents such as OpenAI Skydive look at the screen. A site can be fine for one and broken
for the other.

## Decision
- Each finding belongs to a lens (`structural` or `visual`) and has a stable rule id,
  a severity and a concrete fix.
- A detector is a pure function `PageSnapshot -> FindingDraft[]`. The browser work happens
  once, in extraction; detectors never touch the browser.
- Scores start at 100 per lens. Each rule costs `weight(severity)` for its first occurrence and
  less for each repeat, capped at twice its weight, so one repeated header issue cannot zero a
  site. The overall score is the mean of both lenses.
- Findings repeated across pages (header, footer) are merged into one finding that lists its
  pages.

## Consequences
Detectors are trivial to unit-test and cheap to add. Scores are explainable: every point lost
maps to a listed finding.

## Addendum (2026-12-15): the visual lens covers key pages only
The visual lens runs on the home page and the start page of every flow: the pages an agent
actually looks at to get a task done. This keeps scores identical whichever engine crawled the
site (see [0009](0009-lightpanda-engine.md)) and keeps a long tail of blog pages from drowning
the score. The structural lens still covers every crawled page.
