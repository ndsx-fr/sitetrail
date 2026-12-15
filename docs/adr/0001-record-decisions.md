# 0001. Record architecture decisions

**Status:** Accepted · 2026-12-15

## Context
Sitetrail is open source and will be extended by people who were not in the room. The reasons
behind its shape need to outlive chat logs.

## Decision
Every decision that is costly to reverse gets a short record in `docs/adr/`, numbered, with
context, decision and consequences. Records are never edited after acceptance; a new record
supersedes an old one.

## Consequences
Contributors can learn why things are the way they are before proposing a change.
