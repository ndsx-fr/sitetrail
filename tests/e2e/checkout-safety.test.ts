import { afterAll, beforeAll, expect, test } from "bun:test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ChromiumProvider } from "../../src/browser/browser";
import { silentLogger } from "../../src/core/logger";
import { parseRobots } from "../../src/core/robots";
import type { Flow, PageSnapshot } from "../../src/core/types";
import { PlaywrightCrawler } from "../../src/crawl/crawler";
import { HeuristicDiscoverer } from "../../src/discover/discoverer";
import { PlaywrightTracer } from "../../src/trace/tracer";
import { field, form, page } from "../helpers/factories";
import { serveFixture } from "../helpers/server";

const server = serveFixture("site-fixed");
let browser: ChromiumProvider;

/** A quote button that posts with fetch. Its label is not in IRREVERSIBLE, so only the network guard stops it. */
const QUOTE_PAGE = `<!doctype html><html lang="fr"><body><h1>Atelier</h1>
<button type="button" id="quote">Demander un devis</button>
<script>document.getElementById("quote").onclick = () => fetch("/quote", { method: "POST", body: "x" });</script>
</body></html>`;

function quoteSite() {
  const posts: string[] = [];
  const site = Bun.serve({
    port: 0,
    fetch(req) {
      if (req.method !== "POST")
        return new Response(QUOTE_PAGE, { headers: { "content-type": "text/html" } });
      posts.push(new URL(req.url).pathname);
      return new Response("ok");
    },
  });
  return { url: `http://localhost:${site.port}`, posts, stop: () => site.stop(true) };
}

function quoteFlow(origin: string): Flow {
  return {
    id: "quote",
    kind: "quote",
    goal: "Request a quote",
    startUrl: `${origin}/`,
    formIndex: -1,
    cta: { role: "button", name: "Demander un devis", text: "Demander un devis", css: "#quote" },
    route: [],
  };
}

beforeAll(async () => {
  browser = await ChromiumProvider.launch({ headed: false, userAgentTag: "Sitetrail/test" });
});

afterAll(async () => {
  await browser?.close();
  server.stop();
});

/** A contact form with a card number field. Required fields would block the POST, so none are. */
const PAYMENT_FORM_PAGE = `<!doctype html><html lang="en"><body><h1>Contact</h1>
<form action="/pay" method="post">
<label for="mail">Email</label><input id="mail" name="mail" type="email" autocomplete="email">
<label for="cc">Card number</label><input id="cc" name="cc" autocomplete="cc-number">
<button id="send" type="submit">Send</button>
</form></body></html>`;

function paymentFormSite() {
  const posts: URLSearchParams[] = [];
  const site = Bun.serve({
    port: 0,
    async fetch(req) {
      if (req.method !== "POST")
        return new Response(PAYMENT_FORM_PAGE, { headers: { "content-type": "text/html" } });
      posts.push(new URLSearchParams(await req.text()));
      return new Response("ok");
    },
  });
  return { url: `http://localhost:${site.port}`, posts, stop: () => site.stop(true) };
}

function paymentFormFlow(origin: string): { flow: Flow; pages: PageSnapshot[] } {
  const pages = [
    page({
      url: `${origin}/`,
      forms: [
        form({
          action: "/pay",
          method: "post",
          fields: [
            field({
              type: "email",
              name: "Email",
              fieldName: "mail",
              autocomplete: "email",
              css: "#mail",
            }),
            field({ name: "Card number", fieldName: "cc", autocomplete: "cc-number", css: "#cc" }),
          ],
          submit: { role: "button", name: "Send", text: "Send", css: "#send" },
        }),
      ],
    }),
  ];
  const flow: Flow = {
    id: "contact",
    kind: "contact",
    goal: "Send a message to the business",
    startUrl: `${origin}/`,
    formIndex: 0,
    cta: null,
    route: [],
  };
  return { flow, pages };
}

test("never fills a payment field, and does not submit it in safe mode", async () => {
  const site = paymentFormSite();
  try {
    const { flow, pages } = paymentFormFlow(site.url);
    const { flows } = await new PlaywrightTracer(browser, silentLogger).trace([flow], pages, {
      allowSubmit: false,
      concurrency: 1,
      timeoutMs: 10_000,
      outDir: tmpdir(),
    });
    const card = flows[0]?.steps.find((step) => step.target?.css === "#cc");
    expect(card?.performed).toBe(false);
    expect(card?.note).toBe("not performed: payment field (never filled)");
    expect(flows[0]?.steps.at(-1)?.note).toContain("safe mode");
    expect(site.posts).toEqual([]);
  } finally {
    site.stop();
  }
}, 60_000);

test("never fills a payment field, even when the form is submitted with --allow-submit", async () => {
  const site = paymentFormSite();
  try {
    const { flow, pages } = paymentFormFlow(site.url);
    const { flows } = await new PlaywrightTracer(browser, silentLogger).trace([flow], pages, {
      allowSubmit: true,
      concurrency: 1,
      timeoutMs: 10_000,
      outDir: tmpdir(),
    });
    expect(flows[0]?.steps.at(-1)?.performed).toBe(true);
    expect(site.posts).toHaveLength(1);
    expect(site.posts[0]?.get("mail")).toBeTruthy();
    expect(site.posts[0]?.get("cc") ?? "").toBe("");
  } finally {
    site.stop();
  }
}, 60_000);

test("never pays, even with --allow-submit", async () => {
  const outDir = mkdtempSync(join(tmpdir(), "sitetrail-pay-"));
  const pages = await new PlaywrightCrawler(browser, parseRobots(""), silentLogger, 0).crawl({
    startUrl: server.url,
    maxPages: 20,
    maxDepth: 4,
    concurrency: 4,
    timeoutMs: 10_000,
    outDir,
  });
  const checkout = new HeuristicDiscoverer().discover(pages).filter((f) => f.kind === "checkout");
  expect(checkout).toHaveLength(1);
  const { flows } = await new PlaywrightTracer(browser, silentLogger).trace(checkout, pages, {
    allowSubmit: true,
    concurrency: 1,
    timeoutMs: 10_000,
    outDir,
  });
  const pay = flows[0]?.steps.at(-1);
  expect(pay?.action).toBe("submit");
  expect(pay?.performed).toBe(false);
  expect(pay?.note).toContain("never submitted");
}, 60_000);

test("the network guard stops a click that posts, when allowSubmit is false", async () => {
  const site = quoteSite();
  try {
    const { flows } = await new PlaywrightTracer(browser, silentLogger).trace(
      [quoteFlow(site.url)],
      [],
      { allowSubmit: false, concurrency: 1, timeoutMs: 10_000, outDir: tmpdir() },
    );
    const click = flows[0]?.steps.at(-1);
    expect(click?.performed).toBe(false);
    expect(click?.note).toContain("blocked by the safety guard");
    expect(site.posts).toEqual([]);
  } finally {
    site.stop();
  }
}, 60_000);

test("the same click reaches the server with allowSubmit", async () => {
  const site = quoteSite();
  try {
    const { flows } = await new PlaywrightTracer(browser, silentLogger).trace(
      [quoteFlow(site.url)],
      [],
      { allowSubmit: true, concurrency: 1, timeoutMs: 10_000, outDir: tmpdir() },
    );
    expect(flows[0]?.steps.at(-1)?.performed).toBe(true);
    expect(site.posts).toEqual(["/quote"]);
  } finally {
    site.stop();
  }
}, 60_000);

/** A Shopify-style product form in Japanese, posted to a non-standard path: only its control names give it away. */
const JAPANESE_PRODUCT_PAGE = `<!doctype html><html lang="ja"><head><meta charset="utf-8"></head><body><h1>商品</h1>
<form action="/products/tea/order" method="post">
<input type="hidden" name="form_type" value="product"><input type="hidden" name="id" value="42">
<label for="qty">数量</label><input id="qty" type="number" name="quantity" value="1">
<button type="submit" name="add">カートに追加</button>
</form></body></html>`;

test("finds a product form by its hidden and submit control names, whatever the language", async () => {
  const site = Bun.serve({
    port: 0,
    fetch: () => new Response(JAPANESE_PRODUCT_PAGE, { headers: { "content-type": "text/html" } }),
  });
  try {
    const pages = await new PlaywrightCrawler(browser, parseRobots(""), silentLogger, 0).crawl({
      startUrl: `http://localhost:${site.port}/`,
      maxPages: 1,
      maxDepth: 0,
      concurrency: 1,
      timeoutMs: 10_000,
      outDir: mkdtempSync(join(tmpdir(), "sitetrail-ja-")),
    });
    expect(pages[0]?.forms[0]?.controlNames).toEqual(["form_type", "id", "add"]);
    const checkout = new HeuristicDiscoverer().discover(pages).find((f) => f.kind === "checkout");
    expect(checkout?.cta?.name).toBe("カートに追加");
  } finally {
    site.stop();
  }
});
