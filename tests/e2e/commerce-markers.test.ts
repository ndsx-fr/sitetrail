import { afterAll, beforeAll, expect, test } from "bun:test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ChromiumProvider } from "../../src/browser/browser";
import { silentLogger } from "../../src/core/logger";
import { parseRobots } from "../../src/core/robots";
import { PlaywrightCrawler } from "../../src/crawl/crawler";
import { HeuristicDiscoverer } from "../../src/discover/discoverer";

/** Magento, WooCommerce and Shopify markup, labelled in Greek: only the markup gives roles away. */
const PAGE = `<!doctype html><html lang="el"><head><meta charset="utf-8"><title>Κατάστημα</title></head><body>
<a class="action showcart" href="/checkout/cart/">Καλάθι</a>
<form id="product_addtocart_form" action="/p/12" method="post">
<button id="product-addtocart-button" class="action primary tocart" type="submit">Προσθήκη στο καλάθι</button></form>
<a class="checkout-button" href="/pay-later">Ολοκλήρωση αγοράς</a>
<div id="payment-confirmation"><button type="button">Υποβολή παραγγελίας</button></div>
<button type="button" id="other">Σύγκριση</button>
</body></html>`;

let browser: ChromiumProvider;
let site: ReturnType<typeof Bun.serve>;

beforeAll(async () => {
  browser = await ChromiumProvider.launch({ headed: false, userAgentTag: "Sitetrail/test" });
  site = Bun.serve({
    port: 0,
    fetch: () => new Response(PAGE, { headers: { "content-type": "text/html; charset=utf-8" } }),
  });
});

afterAll(async () => {
  await browser?.close();
  site?.stop(true);
});

test("reads shop roles from platform markup, whatever the language", async () => {
  const pages = await new PlaywrightCrawler(browser, parseRobots(""), silentLogger, 0).crawl({
    startUrl: `http://localhost:${site.port}/`,
    maxPages: 1,
    maxDepth: 0,
    concurrency: 1,
    timeoutMs: 10_000,
    outDir: mkdtempSync(join(tmpdir(), "sitetrail-el-")),
  });
  const roles = Object.fromEntries(
    (pages[0]?.elements ?? []).map((el) => [el.name || el.text, el.commerce]),
  );
  expect(roles["Καλάθι"]).toBe("cart");
  expect(roles["Προσθήκη στο καλάθι"]).toBe("add-to-cart");
  expect(roles["Ολοκλήρωση αγοράς"]).toBe("checkout");
  expect(roles["Υποβολή παραγγελίας"]).toBe("");
  expect(roles["Σύγκριση"]).toBe("");
  const flow = new HeuristicDiscoverer().discover(pages).find((f) => f.addsToCart);
  expect(flow?.cta?.name).toBe("Προσθήκη στο καλάθι");
});
