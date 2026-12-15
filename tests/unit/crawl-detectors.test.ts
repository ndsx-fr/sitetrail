import { describe, expect, test } from "bun:test";
import { classifyForm, routeTo } from "../../src/discover/discoverer";
import {
  brokenLink,
  deepPage,
  jsOnlyLinks,
  missingProductData,
  orphanPage,
} from "../../src/score/detectors/crawl";
import { element, field, form, page } from "../helpers/factories";

const graph = { depth: 1, inbound: 1, inSitemap: true, complete: true };

describe("crawl detectors", () => {
  test("links that only exist after JavaScript", () => {
    expect(jsOnlyLinks.detect(page({ jsOnlyLinks: ["https://a.fr/shop"] }))).toHaveLength(1);
    expect(jsOnlyLinks.detect(page())).toEqual([]);
  });

  test("one finding per broken link", () => {
    const found = brokenLink.detect(
      page({ brokenLinks: [{ url: "https://a.fr/x", status: 404 }] }),
    );
    expect(found.map((f) => f.target?.css)).toEqual(["https://a.fr/x"]);
  });

  test("orphans only when the crawl was complete", () => {
    const orphan = { ...graph, depth: -1, inbound: 0 };
    expect(orphanPage.detect(page({ url: "https://a.fr/o", graph: orphan }))).toHaveLength(1);
    expect(
      orphanPage.detect(page({ url: "https://a.fr/o", graph: { ...orphan, complete: false } })),
    ).toEqual([]);
    expect(
      orphanPage.detect(page({ url: "https://a.fr/o", graph: { ...orphan, inSitemap: false } })),
    ).toEqual([]);
  });

  test("deep pages, except where a purchase ends", () => {
    expect(
      deepPage.detect(page({ url: "https://a.fr/blog/x", graph: { ...graph, depth: 5 } })),
    ).toHaveLength(1);
    expect(
      deepPage.detect(page({ url: "https://a.fr/checkout", graph: { ...graph, depth: 5 } })),
    ).toEqual([]);
    expect(
      deepPage.detect(page({ url: "https://a.fr/blog/x", graph: { ...graph, depth: 3 } })),
    ).toEqual([]);
  });

  test("product pages need schema.org Product data", () => {
    const addToCart = element({ name: "Add to cart", text: "Add to cart" });
    expect(missingProductData.detect(page({ elements: [addToCart] }))).toHaveLength(1);
    expect(missingProductData.detect(page({ elements: [addToCart], productData: true }))).toEqual(
      [],
    );
    expect(missingProductData.detect(page({ elements: [element()] }))).toEqual([]);
  });
});

describe("checkout and routes", () => {
  test("an address form with an email is a checkout", () => {
    const checkout = form({
      fields: [
        field({ type: "email", fieldName: "email", name: "E-mail" }),
        field({ fieldName: "address", name: "Adresse" }),
        field({ fieldName: "postal_code", name: "Code postal" }),
        field({ fieldName: "city", name: "Ville" }),
      ],
    });
    expect(classifyForm(checkout, { url: "https://a.fr/commande", title: "Commande" })).toBe(
      "checkout",
    );
  });

  test("routes follow the shortest chain of named, visible links from home", () => {
    const link = (name: string, href: string) =>
      element({ role: "link", tag: "a", name, text: name, href, css: `a[href="${href}"]` });
    const pages = [
      page({
        url: "https://a.fr/",
        elements: [link("Shop", "https://a.fr/shop"), link("", "https://a.fr/p")],
      }),
      page({ url: "https://a.fr/shop", elements: [link("Chair", "https://a.fr/p")] }),
      page({ url: "https://a.fr/p" }),
    ];
    expect(routeTo("https://a.fr/p", pages).map((r) => [r.url, r.target.name])).toEqual([
      ["https://a.fr/", "Shop"],
      ["https://a.fr/shop", "Chair"],
    ]);
    expect(routeTo("https://a.fr/", pages)).toEqual([]);
  });
});

describe("calls to action", () => {
  test("a heading's #anchor link on the same page is not a booking flow", async () => {
    const { HeuristicDiscoverer } = await import("../../src/discover/discoverer");
    const anchor = element({
      role: "link",
      tag: "a",
      name: "Le parcours de réservation",
      text: "Le parcours de réservation",
      href: "https://a.fr/blog/cas#le-parcours-de-reservation",
    });
    const flows = new HeuristicDiscoverer().discover([
      page({ url: "https://a.fr/blog/cas", elements: [anchor] }),
    ]);
    expect(flows).toEqual([]);
  });
});
