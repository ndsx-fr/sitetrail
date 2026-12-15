---
title: trail.json
description: The format of trail.json, the versioned result every other Sitetrail file is generated from.
---
# trail.json

`trail.json` is the single result of a scan. The report, `agents.md`, the skill and the tests are all generated from it. Use it to build your own dashboards, compare runs, or feed another tool.

Its format is described by a [JSON Schema](https://github.com/ndsx-fr/sitetrail/blob/main/schema/trail.schema.json), shipped in the npm package at `sitetrail/schema/trail.schema.json`.

## Shape

```json
{
  "version": "0.2",
  "generatedAt": "2026-12-15T10:00:00.000Z",
  "tool": { "name": "sitetrail", "version": "0.2.0" },
  "site": { "origin": "https://your-site.com", "name": "your-site.com" },
  "stats": { "pages": 24, "durationMs": 6200 },
  "score": { "overall": 85, "structural": 78, "visual": 92 },
  "pages": [
    {
      "url": "https://your-site.com/contact",
      "title": "Contact",
      "lang": "en",
      "depth": 1,
      "inbound": 12,
      "inSitemap": true,
      "noindex": false
    }
  ],
  "flows": [
    {
      "id": "contact-1",
      "kind": "contact",
      "goal": "Send a message through the contact form",
      "startUrl": "https://your-site.com/contact",
      "status": "traced",
      "route": [
        {
          "url": "https://your-site.com/",
          "target": { "role": "link", "name": "Contact", "text": "Contact", "css": "nav a[href='/contact']" }
        }
      ],
      "steps": [
        {
          "action": "fill",
          "url": "https://your-site.com/contact",
          "target": { "role": "textbox", "name": "Email", "text": "", "css": "#email" },
          "value": "agent.test@example.com",
          "performed": true,
          "locator": "label"
        },
        {
          "action": "submit",
          "url": "https://your-site.com/contact",
          "performed": false,
          "locator": "role"
        }
      ],
      "score": { "overall": 100, "structural": 100, "visual": 100 }
    }
  ],
  "findings": [
    {
      "id": "unlabeled-field-1",
      "rule": "unlabeled-field",
      "severity": "major",
      "lens": "structural",
      "title": "A form field has no label",
      "fix": "Add a <label for> to the field.",
      "url": "https://your-site.com/contact",
      "pages": ["https://your-site.com/contact"]
    }
  ]
}
```

This is shortened: see the schema for every field.

## Main fields

| Field | What it holds |
|---|---|
| `version` | The format version. It changes when the format changes. |
| `score` | `overall`, `structural` and `visual`, from 0 to 100. |
| `pages` | Each page read: URL, title, language, clicks from the start page, links pointing to it, whether it is in the sitemap, whether it is `noindex`. |
| `flows` | Each flow: kind, goal, start page, `status` (`traced` or `failed`), route from the home page, every step and a score. A step has `performed: false` when it was skipped on purpose, like the final submit. |
| `steps[].locator` | How the element was found: `role`, `label`, `text`, `css` (position only) or `none`. |
| `findings` | Each issue: rule, severity, lens, title, fix, the first page (`url`), every page (`pages`) and the element (`target`). |

## Examples

Print the score:

```sh
npx sitetrail https://your-site.com --json | jq .score
```

List critical issues:

```sh
jq -r '.findings[] | select(.severity == "critical") | .rule' sitetrail-out/trail.json
```

## Versioning

The format follows its `version` field, not the package version. Fields are added in minor versions; a field is only removed or renamed with a new version and a note in the [changelog](https://github.com/ndsx-fr/sitetrail/blob/main/CHANGELOG.md).
