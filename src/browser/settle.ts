import type { Page } from "playwright";

/**
 * Waits until the page stops changing: the load event, then no DOM mutation for a quiet
 * window. Client-side routers (Nuxt, Next) change the URL before the new page has rendered,
 * often behind a transition, so a URL check alone acts on the page that is leaving.
 */
export async function settle(page: Page, maxMs = 3000, quietMs = 250): Promise<void> {
  await page.waitForLoadState("load", { timeout: maxMs }).catch(() => {});
  await page
    .evaluate(
      ({ maxMs, quietMs }) =>
        new Promise<void>((resolve) => {
          let timer: ReturnType<typeof setTimeout>;
          const observer = new MutationObserver(() => {
            clearTimeout(timer);
            timer = setTimeout(done, quietMs);
          });
          function done() {
            observer.disconnect();
            resolve();
          }
          observer.observe(document, { subtree: true, childList: true, attributes: true });
          timer = setTimeout(done, quietMs);
          setTimeout(done, maxMs);
        }),
      { maxMs, quietMs },
    )
    .catch(() => {});
}
