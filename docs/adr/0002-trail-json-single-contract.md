# 0002. `trail.json` is the single contract between stages

**Status:** Accepted · 2026-12-15

## Context
Sitetrail produces several outputs (HTML report, ChatGPT/Codex skill, `agents.md`, Playwright
specs) and will later feed a hosted product that diffs runs over time. If each output reads
the browser state directly, outputs drift apart and cannot be tested without a browser.

## Decision
The analysis stages (crawl, discover, trace, score) produce one versioned document,
`trail.json`, described by `schema/trail.schema.json` and the TypeScript types in
`src/core/types.ts`. Every emitter is a pure function of that document. The document carries a
`version` field; breaking changes bump it.

## Consequences
- Emitters are tested with plain objects, no browser needed.
- Third parties can build on the format.
- Anything an emitter needs must be in the trail, which keeps the format honest.
