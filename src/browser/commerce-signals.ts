import type { BrowserContext, Page } from "playwright";

/**
 * Event names shops send when a product goes into the cart, the same in every language:
 * analytics (GA4, Universal Analytics, Meta, TikTok, Pinterest, Klaviyo, Segment) and
 * platform events (WooCommerce, Magento, PrestaShop, Salesforce SFRA).
 */
export const ADD_TO_CART_SIGNALS: ReadonlySet<string> = new Set([
  "add_to_cart",
  "addToCart",
  "AddToCart",
  "addtocart",
  "Added to Cart",
  "Product Added",
  "added_to_cart",
  "wc-blocks_added_to_cart",
  "ajax:addToCart",
  "updateCart",
  "product:afterAddToCart",
]);

export const BEGIN_CHECKOUT_SIGNALS: ReadonlySet<string> = new Set([
  "begin_checkout",
  "checkout",
  "InitiateCheckout",
  "Started Checkout",
  "Checkout Started",
]);

/**
 * Runs in every page before the site's scripts. Platform events need listeners; analytics
 * calls need none: with the tracker hosts blocked, the inline gtag and fbq stubs keep every
 * call queued in window.dataLayer and fbq.queue, read afterwards.
 */
function probe(): void {
  const w = window as unknown as Record<string, unknown> & { __sitetrailSignals: string[] };
  w.__sitetrailSignals = [];
  const record = (name: string) => () => w.__sitetrailSignals.push(name);
  window.addEventListener("wc-blocks_added_to_cart", record("wc-blocks_added_to_cart"), true);
  document.addEventListener("DOMContentLoaded", () => {
    const jquery = w.jQuery as
      | ((target: unknown) => { on(event: string, handler: () => void): void })
      | undefined;
    if (typeof jquery === "function") {
      for (const name of ["added_to_cart", "product:afterAddToCart"])
        jquery(document.body).on(name, record(name));
      jquery(document).on("ajax:addToCart", record("ajax:addToCart"));
    }
    const prestashop = w.prestashop as
      | { on?(event: string, handler: () => void): void }
      | undefined;
    prestashop?.on?.("updateCart", record("updateCart"));
  });
  // a browser payment sheet must never open in safe mode
  const PaymentRequestClass = w.PaymentRequest as { prototype: { show: unknown } } | undefined;
  if (PaymentRequestClass) {
    PaymentRequestClass.prototype.show = () =>
      Promise.reject(new DOMException("Payment blocked by Sitetrail safe mode", "AbortError"));
  }
}

export async function installCommerceProbe(context: BrowserContext): Promise<void> {
  await context.addInitScript(probe);
}

/** Every commerce event name the page has recorded so far, oldest first. */
export async function readCommerceSignals(page: Page): Promise<string[]> {
  return page
    .evaluate(() => {
      const w = window as unknown as Record<string, unknown>;
      const names: string[] = [...((w.__sitetrailSignals as string[] | undefined) ?? [])];
      const entries = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
      for (const item of entries(w.dataLayer)) {
        const call = item as { 0?: unknown; 1?: unknown; event?: unknown };
        if (call[0] === "event" && typeof call[1] === "string") names.push(call[1]);
        else if (typeof call.event === "string") names.push(call.event);
      }
      const queued = [
        ...entries((w.fbq as { queue?: unknown } | undefined)?.queue),
        ...entries(w.ttq),
        ...entries(w._learnq),
        ...entries((w.pintrk as { queue?: unknown } | undefined)?.queue),
      ];
      for (const call of queued) {
        // fbq("track", name), fbq("trackSingle", pixelId, name), ttq/_learnq/pintrk alike
        const args = Array.from(call as ArrayLike<unknown>);
        const name = args[0] === "trackSingle" ? args[2] : args[0] === "track" ? args[1] : null;
        if (typeof name === "string") names.push(name);
      }
      return names;
    })
    .catch(() => []);
}
