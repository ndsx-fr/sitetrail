import type { FindingDraft } from "../../core/types";
import { ADD_TO_CART } from "../../discover/vocabulary";
import type { Detector } from "../detector";

/** Beyond this many clicks from home, agents and search engines rarely get there. */
export const MAX_CLICK_DEPTH = 3;
/** Cart and checkout pages sit at the end of a purchase: being deep is expected there. */
const TRANSACTIONAL = /(cart|panier|checkout|commande|order|basket|payment|paiement|merci|thank)/i;

export const jsOnlyLinks: Detector = {
  rule: "js-only-links",
  lens: "structural",
  detect: (page) =>
    page.jsOnlyLinks.length === 0
      ? []
      : [
          {
            rule: "js-only-links",
            lens: "structural",
            severity: "major",
            title: `${page.jsOnlyLinks.length} link(s) only exist after JavaScript runs`,
            fix: "Render navigation links in the HTML the server sends, so agents and search engines that read raw HTML can follow them.",
            target: null,
            rect: null,
          },
        ],
};

export const brokenLink: Detector = {
  rule: "broken-link",
  lens: "structural",
  detect: (page) =>
    page.brokenLinks.map<FindingDraft>((link) => ({
      rule: "broken-link",
      lens: "structural",
      severity: "major",
      title: `A link leads to an error page (${link.status})`,
      fix: "Fix or remove the link, or redirect the old address to the right page.",
      target: { role: "link", name: "", text: link.url, css: link.url },
      rect: null,
    })),
};

export const orphanPage: Detector = {
  rule: "orphan-page",
  lens: "structural",
  detect: (page) =>
    page.graph.complete &&
    page.graph.inSitemap &&
    page.graph.inbound === 0 &&
    page.graph.depth !== 0
      ? [
          {
            rule: "orphan-page",
            lens: "structural",
            severity: "minor",
            title: "This page is in the sitemap but no page links to it",
            fix: "Link to it from a menu or a related page, or remove it from the sitemap.",
            target: null,
            rect: null,
          },
        ]
      : [],
};

export const deepPage: Detector = {
  rule: "deep-page",
  lens: "structural",
  detect: (page) =>
    page.graph.depth > MAX_CLICK_DEPTH && !TRANSACTIONAL.test(new URL(page.url).pathname)
      ? [
          {
            rule: "deep-page",
            lens: "structural",
            severity: "minor",
            title: `This page is ${page.graph.depth} clicks away from the home page`,
            fix: `Link to it from a page closer to home, so it is at most ${MAX_CLICK_DEPTH} clicks away.`,
            target: null,
            rect: null,
          },
        ]
      : [],
};

export const missingProductData: Detector = {
  rule: "missing-product-data",
  lens: "structural",
  detect: (page) =>
    !page.productData &&
    page.elements.some((el) => el.visible && ADD_TO_CART.test(el.name || el.text))
      ? [
          {
            rule: "missing-product-data",
            lens: "structural",
            severity: "major",
            title: "This product page has no schema.org Product data",
            fix: "Add Product JSON-LD with name, price, currency and availability, so agents can read the offer without guessing.",
            target: null,
            rect: null,
          },
        ]
      : [],
};
