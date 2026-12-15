import { join } from "node:path";

const FIXTURES = join(import.meta.dir, "..", "fixtures");

/** Serves a fixture site on a random port. Test-only, so Bun APIs are fine here. */
export function serveFixture(name: "site" | "site-fixed" = "site") {
  const ROOT = join(FIXTURES, name);
  const server = Bun.serve({
    port: 0,
    async fetch(req) {
      const path = new URL(req.url).pathname;
      const file = Bun.file(join(ROOT, path.endsWith("/") ? `${path}index.html` : path));
      if (req.method !== "GET" || !(await file.exists()))
        return new Response("Not found", { status: 404 });
      // sitemaps need absolute URLs, and the port is random
      if (path.endsWith(".xml")) {
        const xml = (await file.text()).replaceAll("{{origin}}", new URL(req.url).origin);
        return new Response(xml, { headers: { "content-type": "application/xml" } });
      }
      return new Response(file);
    },
  });
  return { url: `http://localhost:${server.port}`, stop: () => server.stop(true) };
}
