import { join } from "node:path";

const ROOT = join(import.meta.dir, "..", "fixtures", "site");

/** Serves the fixture site on a random port. Test-only, so Bun APIs are fine here. */
export function serveFixture() {
  const server = Bun.serve({
    port: 0,
    async fetch(req) {
      const path = new URL(req.url).pathname;
      const file = Bun.file(join(ROOT, path.endsWith("/") ? `${path}index.html` : path));
      if (req.method !== "GET" || !(await file.exists()))
        return new Response("Not found", { status: 404 });
      return new Response(file);
    },
  });
  return { url: `http://localhost:${server.port}`, stop: () => server.stop(true) };
}
