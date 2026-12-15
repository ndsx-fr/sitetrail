# 0007. Heuristic flow discovery first, models behind an interface

**Status:** Accepted · 2026-12-15

## Context
Flow discovery could use a language model, but requiring an API key would kill the
`npx sitetrail <url>` first-run experience, add cost and make results non-deterministic.

## Decision
v0.1 ships `HeuristicDiscoverer`: form shapes (email + textarea = contact, password = login)
and a French/English intent vocabulary for calls to action. Discovery sits behind the
`FlowDiscoverer` interface so an AI discoverer (bring your own key) can be added later without
changing the pipeline.

## Consequences
Deterministic, offline, free. Unusual flows may be missed until the AI mode exists.
