---
title: Use it in CI
description: Fail a build when your site gets harder for agents to use, with GitHub Actions, GitLab CI or any runner.
---
# Use it in CI

A redesign can break a contact form for agents without anyone noticing. Run Sitetrail on every deploy and fail the build when the score drops.

## How it works

`--fail-under <n>` makes Sitetrail exit with code `1` when the overall score is below `n`. CI treats that as a failure.

| Exit code | Meaning |
|---|---|
| `0` | Scan done, score at or above `--fail-under` (or no threshold). |
| `1` | Score below `--fail-under`. |
| `2` | The scan could not run: bad URL, browser missing, robots.txt unreadable… |

## GitHub Actions

```yaml
name: Agent readiness
on:
  push:
    branches: [main]
  pull_request:

jobs:
  sitetrail:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/setup-node@v7
        with:
          node-version: 24
      - run: npx playwright install --with-deps chromium
      - run: npx sitetrail https://staging.your-site.com --fail-under 90 --quiet
      - uses: actions/upload-artifact@v7
        if: always()
        with:
          name: sitetrail-report
          path: sitetrail-out/
```

The report is uploaded even when the check fails, so you can open it from the run page.

## GitLab CI

```yaml
sitetrail:
  image: mcr.microsoft.com/playwright:v1.66.0-noble
  script:
    - npx sitetrail https://staging.your-site.com --fail-under 90 --quiet
  artifacts:
    when: always
    paths:
      - sitetrail-out/
```

## Scan a preview build

Start your site in the job, then scan `localhost`:

```sh
npm run build && npm run preview &
npx wait-on http://localhost:4173
npx sitetrail http://localhost:4173 --fail-under 90 --quiet
```

## Choose a threshold

Run Sitetrail once, note the score, and set `--fail-under` a few points under it. Raise it as you fix issues. A threshold that is too high fails on noise; one that is too low catches nothing.

## Keep the flow tests

Each scan writes `flows/*.spec.ts`: plain Playwright tests, one per flow. Copy them into your test folder to check your forms on every deploy, even without Sitetrail:

```sh
cp sitetrail-out/flows/*.spec.ts tests/agents/
npx playwright test tests/agents
```
