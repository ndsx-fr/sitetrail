---
title: Installation
description: What you need to run Sitetrail, how to install it, and how to add Lightpanda for faster scans.
---
# Installation

## Requirements

| What | Version | Why |
|---|---|---|
| Node.js | 20 or newer | Runs Sitetrail. macOS, Linux and Windows all work. |
| Chromium for Playwright | installed once | Walks your flows and takes screenshots. |
| Lightpanda | optional | Crawls pages faster. See [Lightpanda](lightpanda.md). |

## Run it without installing

`npx` downloads Sitetrail and runs it. This is the easiest way, and always gives you the latest version:

```sh
npx sitetrail https://your-site.com
```

## Install it for good

```sh
npm install -g sitetrail
sitetrail --version
```

You can also add it to a project, which is what you want for [CI](ci.md):

```sh
npm install --save-dev sitetrail
npx sitetrail http://localhost:3000
```

## Install the browser

Sitetrail drives a real Chromium through Playwright. Install it once:

```sh
npx playwright install chromium
```

On a fresh Linux machine or a CI runner, add the system libraries too:

```sh
npx playwright install --with-deps chromium
```

> **Tip:** If the first scan stops with "Executable doesn't exist", this step was skipped.

## Check it works

```sh
sitetrail --help
```

Next: [your first scan](quick-start.md).
