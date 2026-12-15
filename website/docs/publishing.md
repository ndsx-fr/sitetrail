---
title: Publish the files for agents
description: Put agents.md and the generated skill on your site so agents know how to use it.
---
# Publish the files for agents

Every scan writes files that tell agents how your site works. Publishing them helps agents that read pages; fixing the issues helps all of them.

## agents.md

A plain-language map of your flows: what a client can do, where, and how.

1. Copy `sitetrail-out/agents.md` to the root of your site, so it is served at `https://your-site.com/agents.md`.
2. If you have an `llms.txt`, link to it:

```text
# Your business
> One line on what you do.

- [How to use this site](https://your-site.com/agents.md)
```

## The skill for ChatGPT and Codex

`sitetrail-out/skills/<site>/SKILL.md` teaches an agent your flows step by step. Share it with clients who use ChatGPT or Codex, or publish it next to `agents.md`.

## Keep them up to date

Re-run Sitetrail after each redesign and publish the new files. In [CI](ci.md), you can copy them into your build so they are always current.

## Pixel agents

Agents that look at the screen and click, like Skydive, do not read these files. For them, what counts is the visual score and the fixes in the report.
