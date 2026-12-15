# 0005. Safe by default

**Status:** Accepted · 2026-12-15

## Context
Sitetrail fills forms and clicks buttons on real websites. A careless run could send messages,
create accounts or place orders, or hammer a server.

## Decision
- Stay on the start origin. Follow `robots.txt` per RFC 9309: a 4xx means allow all, a 5xx or
  network error means disallow all.
- Limit pages, depth and concurrency, and identify as `Sitetrail` in the User-Agent.
- Fill forms with clearly fake data (`example.com` addresses, "please ignore" messages).
- Never perform the final irreversible step (submit, pay, book, sign up). Record it with
  `performed: false`. Search is the one exception, since it changes nothing.
- `--allow-submit` performs submits, for staging sites the user controls.

## Consequences
Traces stop one step short of success, so success signals are inferred, not observed. The
hosted verifier (later) runs on sites whose owners opted in.
