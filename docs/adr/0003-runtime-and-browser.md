# 0003. Bun for development, Node-compatible package, Playwright Chromium

**Status:** Accepted · 2026-12-15

## Context
Users run `npx sitetrail <url>`, which means Node. Development speed matters too.

## Decision
- Develop and test with Bun (fast installs, built-in test runner, TypeScript without a build).
- Source code uses only Node APIs (`node:fs`, `node:path`, `fetch`), never `Bun.*`, so the
  bundle built by `bun build --target=node` runs on Node 20+.
- Drive Chromium with Playwright: it gives reliable navigation, role-based locators that match
  how agents target elements, and screenshots. Playwright stays an external dependency.

## Consequences
Tests may use Bun APIs (for the fixture server), the shipped code may not. The first run needs
`npx playwright install chromium`; the CLI says so when the browser is missing.
