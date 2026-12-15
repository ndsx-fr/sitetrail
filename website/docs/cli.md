---
title: Command line
description: Every sitetrail option, its default, and examples.
---
# Command line

```text
sitetrail <url> [options]
```

`<url>` is the page to start from, usually your home page. `https://` is added if you leave it out.

## Options

| Option | Default | What it does |
|---|---|---|
| `-o, --out <dir>` | `./sitetrail-out` | Where to write the report and files. |
| `--max-pages <n>` | `30` | How many pages to read at most. |
| `--max-depth <n>` | `4` | How many clicks away from the start page to go. |
| `-c, --concurrency <n>` | `4` | Pages read in parallel (1 to 16). |
| `-e, --engine <name>` | `auto` | `auto`, `lightpanda` or `chromium`. See [Lightpanda](lightpanda.md). |
| `--timeout <ms>` | `15000` | How long to wait for a page to load (at least 1000). |
| `--allow-submit` | off | Click the final submit button. Only on [staging sites](staging.md). |
| `--fail-under <n>` | none | Exit with code 1 if the overall score is below `n`. See [CI](ci.md). |
| `--json` | off | Print `trail.json` to stdout. Implies `--quiet`. |
| `--headed` | off | Show the browser while it works. Uses Chromium. |
| `-q, --quiet` | off | Only print warnings and the summary. |
| `-h, --help` | | Show help. |
| `-v, --version` | | Show the version. |

## Environment variables

| Variable | What it does |
|---|---|
| `LIGHTPANDA_BIN` | Path to the Lightpanda binary, if it is not on your `PATH`. |

## Exit codes

| Code | Meaning |
|---|---|
| `0` | Done. |
| `1` | The score is below `--fail-under`. |
| `2` | The scan could not run. The reason is printed after `error:`. |

## Examples

### A bigger site

```sh
npx sitetrail https://your-site.com --max-pages 150 --concurrency 6
```

### Watch what it does

```sh
npx sitetrail https://your-site.com --headed --concurrency 1
```

### Only the result, as JSON

```sh
npx sitetrail https://your-site.com --json > trail.json
```

### A slow site

```sh
npx sitetrail https://your-site.com --timeout 40000 --concurrency 2
```

### Keep reports side by side

```sh
npx sitetrail https://your-site.com -o reports/$(date +%F)
```
