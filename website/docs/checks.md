---
title: Checks
description: Every issue Sitetrail can report, why it blocks agents, and how to fix it, with before and after examples.
---
# Checks

Each check has an id (shown in the report and in `trail.json`), a lens and a severity. The lens says which [score](scoring.md) it affects.

| Check | Lens | Severity |
|---|---|---|
| [`unnamed-control`](#unnamed-control) | structural | critical |
| [`unlabeled-field`](#unlabeled-field) | structural | major |
| [`missing-autocomplete`](#missing-autocomplete) | structural | minor |
| [`placeholder-only-label`](#placeholder-only-label) | visual | minor |
| [`non-semantic-clickable`](#non-semantic-clickable) | structural | major |
| [`form-without-submit`](#form-without-submit) | structural | major |
| [`missing-page-title`](#missing-page-title) | structural | minor |
| [`missing-lang`](#missing-lang) | structural | minor |
| [`no-semantic-locator`](#no-semantic-locator) | structural | major |
| [`unreachable-field`](#unreachable-field) | structural | critical |
| [`blocked-interaction`](#blocked-interaction) | visual | critical |
| [`unusable-entry-link`](#unusable-entry-link) | structural | major |
| [`no-path-to-checkout`](#no-path-to-checkout) | structural | critical |
| [`js-only-links`](#js-only-links) | structural | major |
| [`broken-link`](#broken-link) | structural | major |
| [`orphan-page`](#orphan-page) | structural | minor |
| [`deep-page`](#deep-page) | structural | minor |
| [`missing-product-data`](#missing-product-data) | structural | major |
| [`icon-only-control`](#icon-only-control) | visual | major |
| [`tiny-target`](#tiny-target) | visual | minor |
| [`occluded-target`](#occluded-target) | visual | critical |
| [`hover-only-menu`](#hover-only-menu) | visual | major |
| [`consent-wall`](#consent-wall) | visual | major, or minor if it can be closed |
| [`captcha`](#captcha) | visual | critical |

## Page structure

### `unnamed-control`

A button or link has no name: no text, no `aria-label`, no `title`. An agent reading the page sees "button" and cannot know what it does.

```html
<!-- Before -->
<a href="/cart"><svg>…</svg></a>

<!-- After -->
<a href="/cart" aria-label="Cart"><svg aria-hidden="true">…</svg></a>
```

### `unlabeled-field`

A form field has no label. The agent does not know what to type.

```html
<!-- Before -->
<input type="text" name="f_2">

<!-- After -->
<label for="company">Company</label>
<input id="company" type="text" name="company" autocomplete="organization">
```

### `missing-autocomplete`

A field that holds personal data (email, phone, first or last name, company, address, postal code, city, country, password) has no `autocomplete` token. Browsers cannot offer to fill it, and an agent has to guess what the field expects.

```html
<!-- Before -->
<label for="mail">Email</label>
<input id="mail" type="email" name="mail">

<!-- After -->
<label for="mail">Email</label>
<input id="mail" type="email" name="mail" autocomplete="email">
```

Passwords take `autocomplete="new-password"` on a signup form and `autocomplete="current-password"` on a login form.

### `placeholder-only-label`

The only label is the placeholder. It disappears as soon as the field is filled, so an agent checking its work from a screenshot no longer knows which field is which.

```html
<!-- Before -->
<input type="tel" placeholder="Phone">

<!-- After -->
<label for="phone">Phone</label>
<input id="phone" type="tel" placeholder="+33 6 12 34 56 78">
```

### `non-semantic-clickable`

A `div` or `span` acts as a button or link. Agents look for buttons and links; this is neither.

```html
<!-- Before -->
<div class="cta" onclick="location='/quote'">Get a quote</div>

<!-- After -->
<a class="cta" href="/quote">Get a quote</a>
```

### `form-without-submit`

A form has no submit button. Agents look for one to finish.

```html
<!-- Before: sent by JavaScript when the last field changes -->
<form id="newsletter"><input type="email" name="email"></form>

<!-- After -->
<form id="newsletter">
  <label for="nl-email">Email</label>
  <input id="nl-email" type="email" name="email">
  <button type="submit">Subscribe</button>
</form>
```

### `missing-page-title`

The page has no `<title>`. Agents use it to know where they are and to report back.

```html
<title>Contact · Your Business</title>
```

### `missing-lang`

The page does not declare its language. Agents fill forms and read dates better when they know it.

```html
<html lang="fr">
```

## Flows

These come from walking each flow, so they only appear on flow pages.

### `no-semantic-locator`

An element of a flow could only be found by its position in the page (a CSS path), not by its role, label or text. It works today and breaks with the next layout change. Give it a label or an accessible name.

### `unreachable-field`

A field of a flow could not be found or filled: hidden, disabled, or covered. The agent cannot finish.

### `blocked-interaction`

A button or field is there but cannot be used: another element is on top of it, it is outside the screen, or it does not react. Look at the screenshot in the report.

### `unusable-entry-link`

A link on the route from the home page to a flow cannot be followed. The form exists, but an agent starting from your home page will not reach it. Use a plain, visible `<a href>`.

### `no-path-to-checkout`

After "Add to cart", nothing visible leads to the cart or the checkout. Often the cart only opens in a drawer on hover. Show a "View cart" or "Checkout" link or button once an item is added. See [shops](shops.md).

## Crawl

### `js-only-links`

Links appear only after JavaScript runs. Agents and crawlers that read the HTML your server sends do not see them, so the pages behind them are invisible.

```html
<!-- Before: the menu is built in the browser -->
<nav id="menu"></nav>
<script>renderMenu(document.getElementById("menu"))</script>

<!-- After: the links are in the HTML; JavaScript can still enhance the menu -->
<nav id="menu">
  <a href="/services">Services</a>
  <a href="/shop">Shop</a>
  <a href="/contact">Contact</a>
</nav>
```

With React, Vue or Svelte, use server-side rendering or static generation for pages with navigation.

### `broken-link`

A link leads to an error page (4xx or 5xx). Fix the link or add a redirect.

### `orphan-page`

A page is in your sitemap but no page links to it. Agents that browse do not find it. Link to it, or take it out of the sitemap.

### `deep-page`

A page is more than 3 clicks from the home page. Agents give up on long routes. Link to it from a page closer to home: a menu, a category page or the footer. Cart and checkout pages are not counted.

### `missing-product-data`

A product page has no schema.org `Product` data. Agents comparing products read name, price, currency and availability from it. See [shops](shops.md#add-product-data) for an example.

## Visual

These affect agents that look at the screen. They are checked on the home page and the page where each flow starts.

### `icon-only-control`

A button shows only an icon. A pixel agent sees a magnifier or a hamburger and has to guess. Add a short visible word.

```html
<!-- Before -->
<button aria-label="Search"><svg>…</svg></button>

<!-- After -->
<button><svg aria-hidden="true">…</svg> Search</button>
```

### `tiny-target`

A button or link is smaller than 24 × 24 pixels. Agents that click coordinates miss it.

```css
.icon-button { min-width: 44px; min-height: 44px; }
```

### `occluded-target`

Another element covers a button or field: a sticky header, a chat bubble, a banner. A click lands on the wrong thing. Move it, or leave space for it.

### `hover-only-menu`

Links show only on mouse hover. Agents do not hover. Make the menu open on click too, or show its links.

### `consent-wall`

A cookie banner covers the page. If it has a clear "Accept" or "Reject" button, Sitetrail closes it and reports a minor issue; if not, the issue is major and pixel agents are stuck.

```html
<div role="dialog" aria-label="Cookies">
  <p>We use cookies to measure the audience.</p>
  <button>Reject</button>
  <button>Accept</button>
</div>
```

### `captcha`

A CAPTCHA blocks the flow. Agents acting for your clients cannot solve it. Use invisible or risk-based protection (such as a honeypot field or rate limiting) on forms that agents should be able to use.
