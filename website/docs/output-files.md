---
title: Output files
description: Every file Sitetrail writes, what it is for, and who reads it.
---
# Output files

Everything goes to `./sitetrail-out`, or the folder you pass to `-o`.

```text
sitetrail-out/
├── report.html
├── agents.md
├── trail.json
├── skills/
│   └── your-site-com/
│       └── SKILL.md
├── flows/
│   ├── contact.spec.ts
│   └── checkout.spec.ts
└── screens/
```

| File | For | What it is |
|---|---|---|
| `report.html` | You | The score, each flow step by step with screenshots, and every issue with its fix. One file, works offline. See [reading the report](reading-the-report.md). |
| `agents.md` | Agents that read pages | A plain-language map of your flows. [Publish it](publishing.md) on your site. |
| `skills/<site>/SKILL.md` | ChatGPT, Codex | A skill that teaches an agent your flows. |
| `flows/*.spec.ts` | Your tests | One Playwright test per flow. See [CI](ci.md#keep-the-flow-tests). |
| `trail.json` | Tools | The full result. Every other file is made from it. See [trail.json](trail-json.md). |
| `screens/` | The report | Screenshots of each step. |

The folder is replaced on each run. Use `-o` to keep several runs.
