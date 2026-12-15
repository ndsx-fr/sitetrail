import { afterAll, beforeAll, expect, test } from "bun:test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ChromiumProvider } from "../../src/browser/browser";
import { silentLogger } from "../../src/core/logger";
import { parseRobots } from "../../src/core/robots";
import { PlaywrightCrawler } from "../../src/crawl/crawler";
import { HeuristicDiscoverer } from "../../src/discover/discoverer";
import { PlaywrightTracer } from "../../src/trace/tracer";

/**
 * A Swedish shop on custom routes: nothing in it matches a word list or a known platform URL.
 * Adding to the cart posts JSON to an API and bumps a counter; the order is another API call.
 */
const layout = (body: string) => `<!doctype html><html lang="sv"><head><meta charset="utf-8">
<title>Möbelbutik</title></head><body><nav><a href="/">Hem</a> <a id="cart" href="/varukorg">Varukorg (0)</a></nav>
<main>${body}</main></body></html>`;

const productPage = (name: string, extra: string) =>
  layout(`<h1>${name}</h1>
<script type="application/ld+json">{"@context":"https://schema.org","@type":"Product","name":"${name}","offers":{"@type":"Offer","price":"249","priceCurrency":"SEK"}}</script>
<form id="buy"><label for="qty">Antal</label><input id="qty" type="number" name="qty" value="1">
<button type="submit">Lägg i varukorgen</button></form>
<script>
document.getElementById("buy").addEventListener("submit", async (event) => {
  event.preventDefault();
  await fetch("/api/basket/items", { method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ sku: "${name}", qty: 1 }) });
  window.dataLayer = window.dataLayer || [];
  window.dataLayer.push({ event: "add_to_cart", ecommerce: { items: [{ item_id: "${name}" }] } });
  document.getElementById("cart").textContent = "Varukorg (1)";
  ${extra}
});
</script>`);

const PAGES: Record<string, string> = {
  "/": layout('<h1>Möbelbutik</h1><a href="/produkt/stol">Ekstol</a>'),
  "/produkt/stol": productPage("Ekstol", ""),
  // a one-click order slipped into the add-to-cart handler: the guard must stop it all the same
  "/produkt/bord": productPage(
    "Ekbord",
    'fetch("/api/place-order", { method: "POST", body: "{}" }).catch(() => {});',
  ),
  "/varukorg": layout('<h1>Varukorg</h1><p>Ekstol × 1</p><a href="/kassa">Till kassan</a>'),
  "/kassa": layout(`<h1>Kassa</h1><form id="order">
<label for="e">E-post</label><input id="e" type="email" name="e" autocomplete="email" required>
<label for="a">Gatuadress</label><input id="a" name="a" autocomplete="street-address" required>
<label for="p">Postnummer</label><input id="p" name="p" autocomplete="postal-code" required>
<label for="o">Ort</label><input id="o" name="o" autocomplete="address-level2" required>
<button type="submit">Slutför köp</button></form>
<script>
document.getElementById("order").addEventListener("submit", (event) => {
  event.preventDefault();
  fetch("/api/orders", { method: "POST", body: "{}" });
});
</script>`),
};

let browser: ChromiumProvider;
let site: ReturnType<typeof Bun.serve>;
const posts: string[] = [];

beforeAll(async () => {
  browser = await ChromiumProvider.launch({ headed: false, userAgentTag: "Sitetrail/test" });
  site = Bun.serve({
    port: 0,
    fetch(req) {
      const path = new URL(req.url).pathname;
      if (req.method !== "GET") {
        posts.push(path);
        return Response.json({ ok: true });
      }
      const html = PAGES[path];
      return html
        ? new Response(html, { headers: { "content-type": "text/html; charset=utf-8" } })
        : new Response("not found", { status: 404 });
    },
  });
});

afterAll(async () => {
  await browser?.close();
  site?.stop(true);
});

test("walks product → cart → checkout on custom routes in any language, never ordering", async () => {
  const outDir = mkdtempSync(join(tmpdir(), "sitetrail-sv-"));
  const pages = await new PlaywrightCrawler(browser, parseRobots(""), silentLogger, 0).crawl({
    startUrl: `http://localhost:${site.port}/`,
    maxPages: 10,
    maxDepth: 3,
    concurrency: 2,
    timeoutMs: 10_000,
    outDir,
  });
  const flow = new HeuristicDiscoverer().discover(pages).find((f) => f.addsToCart);
  expect(flow?.cta?.name).toBe("Lägg i varukorgen");
  if (!flow) return;

  const { flows } = await new PlaywrightTracer(browser, silentLogger).trace([flow], pages, {
    allowSubmit: false,
    concurrency: 1,
    timeoutMs: 10_000,
    outDir,
  });
  const steps = flows[0]?.steps ?? [];
  const clicks = steps.filter((s) => s.action === "click");
  expect(clicks.map((s) => s.performed)).toEqual([true, true, true, true]);
  expect(clicks.map((s) => s.target?.name)).toEqual([
    "Ekstol",
    "Lägg i varukorgen",
    "Varukorg (1)",
    "Till kassan",
  ]);
  expect(clicks[1]?.note).toContain("POST /api/basket/items");
  expect(clicks[1]?.note).toContain("add_to_cart");
  expect(steps.filter((s) => s.action === "fill").every((s) => s.performed)).toBe(true);
  expect(steps.at(-1)?.action).toBe("submit");
  expect(steps.at(-1)?.performed).toBe(false);
  expect(posts).toEqual(["/api/basket/items"]);

  posts.length = 0;
  const oneClick = { ...flow, startUrl: `http://localhost:${site.port}/produkt/bord`, route: [] };
  const [traced] = (
    await new PlaywrightTracer(browser, silentLogger).trace([oneClick], pages, {
      allowSubmit: false,
      concurrency: 1,
      timeoutMs: 10_000,
      outDir,
    })
  ).flows;
  const addStep = traced?.steps.find((s) => s.action === "click");
  expect(addStep?.performed).toBe(false);
  expect(addStep?.note).toContain("safety guard");
  expect(traced?.steps.filter((s) => s.action === "click")).toHaveLength(1);
  expect(posts).toEqual(["/api/basket/items"]);
}, 90_000);
