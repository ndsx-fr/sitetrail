---
title: Shops and checkouts
description: How Sitetrail walks an e-commerce site from a product to the checkout form, without ever paying.
---
# Shops and checkouts

On a shop, the flow that matters most is buying. Sitetrail walks it the way an agent would, and stops before anything is paid.

## What it does

1. Finds a product page: a page with an "Add to cart" button, or with schema.org `Product` data.
2. Finds the route from the home page to that product, for example *Home > Shop > Oak chair*.
3. Clicks **Add to cart**.
4. Looks for a visible way to the cart and checkout: "View cart", "Cart", "Checkout", "Commander", "Passer commande"…
5. Fills the checkout form (name, email, phone, address) with fake data.
6. **Stops.** The checkout form is never submitted, not even with `--allow-submit`.

```text
checkout  Home > Boutique > Chaise > Ajouter au panier > Voir le panier > Passer commande
          5 fields filled · submit not performed
```

> **Warning:** Sitetrail never clicks a button that pays or confirms an order ("Pay", "Place order", "Confirm order", "Payer"…), whatever options you pass.

## Checks specific to shops

| Check | What it means |
|---|---|
| [`missing-product-data`](checks.md#missing-product-data) | A product page without schema.org Product data (name, price, currency, availability). Agents compare offers with this data. |
| [`no-path-to-checkout`](checks.md#no-path-to-checkout) | After "Add to cart", nothing visible leads to the cart or checkout. Often the cart only opens in a hover drawer. |
| [`deep-page`](checks.md#deep-page) | A product more than 3 clicks from home. |
| [`unusable-entry-link`](checks.md#unusable-entry-link) | A link on the way to the product cannot be clicked. |

## Add product data

```html
<script type="application/ld+json">
{
  "@context": "https://schema.org",
  "@type": "Product",
  "name": "Oak chair",
  "image": "https://your-shop.com/img/oak-chair.jpg",
  "offers": {
    "@type": "Offer",
    "price": "189.00",
    "priceCurrency": "EUR",
    "availability": "https://schema.org/InStock"
  }
}
</script>
```

## Large catalogues

Sitetrail does not need every product. It reads your sitemap, crawls up to `--max-pages` pages, and walks the checkout for one product. For a large shop, raise the page budget to cover your categories:

```sh
npx sitetrail https://your-shop.com --max-pages 150 --concurrency 6
```
