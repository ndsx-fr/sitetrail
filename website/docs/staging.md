---
title: Staging and real submits
description: Scan a staging site and let Sitetrail send forms for real with --allow-submit.
---
# Staging and real submits

By default Sitetrail fills forms but never sends them, except search. That proves an agent can fill the form, not that sending it works.

On a staging site you control, `--allow-submit` lets it click the final button too:

```sh
npx sitetrail https://staging.your-site.com --allow-submit
```

> **Warning:** With `--allow-submit`, messages, quote requests and sign-ups are really sent. Only use it on a site where that is fine: staging, or production with a test inbox.

## What is never submitted

Even with `--allow-submit`:

- **Checkout forms** are filled and stopped before the order.
- **Payment and order buttons** ("Pay", "Place order", "Confirm order") are never clicked.
- **Logout, delete and unsubscribe** links are never followed.

## The fake data

Forms are filled with values that are easy to find and filter:

| Field | Value |
|---|---|
| Email | `agent.test@example.com` |
| First name, last name | `Test`, `Agent` |
| Phone | `+33600000000` |
| Message | `Sitetrail test message from an automated agent-readiness scan. Please ignore.` |
| Password | `Sitetrail-Test-1234!` |
| Date | Two weeks from today, at 10:00 |
| Company, postcode, city | `Example Company`, `59000`, `Lille` |

Filter `agent.test@example.com` in your CRM or inbox to drop these.

## Sites in development

Sitetrail works on `localhost`:

```sh
npx sitetrail http://localhost:3000 --allow-submit
```
