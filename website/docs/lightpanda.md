---
title: Faster scans with Lightpanda
description: Use the Lightpanda headless browser to crawl faster, and keep Chromium for flows and screenshots.
---
# Faster scans with Lightpanda

[Lightpanda](https://lightpanda.io) is a headless browser built for automation. It starts in milliseconds and uses a fraction of Chromium's memory.

When it is installed, Sitetrail uses it to **crawl**, and keeps Chromium to **walk flows and take screenshots**. Scores are the same either way.

## Install

Download the binary for your system from [lightpanda.io](https://lightpanda.io), then either:

- put `lightpanda` on your `PATH`, or
- set `LIGHTPANDA_BIN`:

```sh
export LIGHTPANDA_BIN=/path/to/lightpanda
npx sitetrail https://your-site.com
```

When it is picked up, the log says:

```text
Engine: Lightpanda (crawl) + Chromium (flows, visual checks)
```

## Choose the engine

| `--engine` | Behaviour |
|---|---|
| `auto` (default) | Lightpanda for the crawl if installed, Chromium otherwise. Falls back to Chromium if Lightpanda fails to start. |
| `lightpanda` | Lightpanda for the crawl. Fails if it is missing. |
| `chromium` | Chromium for everything. |

`--headed` always uses Chromium, so you can watch.
