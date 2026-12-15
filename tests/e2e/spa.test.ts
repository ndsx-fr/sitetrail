import { afterAll, beforeAll, expect, test } from "bun:test";
import { tmpdir } from "node:os";
import { ChromiumProvider } from "../../src/browser/browser";
import { silentLogger } from "../../src/core/logger";
import type { Flow } from "../../src/core/types";
import { PlaywrightTracer } from "../../src/trace/tracer";
import { field, form, page } from "../helpers/factories";

/**
 * A client-side router like Nuxt or Next: clicking the link changes the URL at once, but the
 * contact form only renders after a leave transition. Opened directly, /contact renders at once.
 */
const SPA = `<!doctype html><html lang="en"><head><meta charset="utf-8"></head><body><main id="app"></main>
<script>
const app = document.getElementById("app");
const home = '<h1>Home</h1><a id="to-contact" href="/contact">Contact</a>';
const contact = '<h1>Contact</h1><form><label for="email">Email</label><input id="email" type="email" name="email" autocomplete="email">'
  + '<label for="message">Message</label><textarea id="message" name="message"></textarea><button>Send</button></form>';
function render(path) { app.innerHTML = path === "/contact" ? contact : home; bind(); }
function bind() {
  document.getElementById("to-contact")?.addEventListener("click", (event) => {
    event.preventDefault();
    history.pushState({}, "", "/contact");
    app.style.transition = "opacity 0.6s";
    app.style.opacity = "0.3";
    setTimeout(() => { app.style.opacity = "1"; render("/contact"); }, 700);
  });
}
render(location.pathname);
</script></body></html>`;

let browser: ChromiumProvider;
let site: ReturnType<typeof Bun.serve>;

beforeAll(async () => {
  browser = await ChromiumProvider.launch({ headed: false, userAgentTag: "Sitetrail/test" });
  site = Bun.serve({
    port: 0,
    fetch: () => new Response(SPA, { headers: { "content-type": "text/html" } }),
  });
});

afterAll(async () => {
  await browser?.close();
  site?.stop(true);
});

test("waits for a client-side route to render before filling its form", async () => {
  const origin = `http://localhost:${site.port}`;
  const contactUrl = `${origin}/contact`;
  const pages = [
    page({
      url: contactUrl,
      forms: [
        form({
          fields: [
            field({ type: "email", name: "Email", fieldName: "email", css: "#email" }),
            field({ tag: "textarea", name: "Message", fieldName: "message", css: "#message" }),
          ],
          submit: { role: "button", name: "Send", text: "Send", css: "form > button" },
        }),
      ],
    }),
  ];
  const flow: Flow = {
    id: "contact",
    kind: "contact",
    goal: "Send a message to the business",
    startUrl: contactUrl,
    formIndex: 0,
    cta: null,
    route: [
      {
        url: `${origin}/`,
        target: { role: "link", name: "Contact", text: "Contact", css: "#to-contact" },
      },
    ],
  };
  const { flows } = await new PlaywrightTracer(browser, silentLogger).trace([flow], pages, {
    allowSubmit: false,
    concurrency: 1,
    timeoutMs: 10_000,
    outDir: tmpdir(),
  });
  const steps = flows[0]?.steps ?? [];
  expect(steps.find((s) => s.action === "click")?.performed).toBe(true);
  expect(steps.filter((s) => s.action === "fill").map((s) => s.performed)).toEqual([true, true]);
}, 60_000);
