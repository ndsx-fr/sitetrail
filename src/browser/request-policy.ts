import type { BrowserContext, Request } from "playwright";

/**
 * Analytics, ads and session-replay hosts. They never change what an agent can do on the
 * page, but they cost load time on every visit, so the crawl and the flows skip them.
 */
export const TRACKER_HOST =
  /(^|\.)(google-analytics\.com|googletagmanager\.com|googleadservices\.com|doubleclick\.net|googlesyndication\.com|facebook\.net|connect\.facebook\.com|hotjar\.com|hotjar\.io|clarity\.ms|segment\.(io|com)|mixpanel\.com|amplitude\.com|fullstory\.com|tiktok\.com|analytics\.tiktok\.com|snap\.licdn\.com|ads\.linkedin\.com|bat\.bing\.com|matomo\.cloud|plausible\.io|crisp\.chat|intercom\.io|intercomcdn\.com|hs-scripts\.com|hs-analytics\.net)$/i;

export function isBlocked(url: string, resourceType: string, blockMedia: boolean): boolean {
  if (blockMedia && resourceType === "media") return true;
  try {
    return TRACKER_HOST.test(new URL(url).hostname);
  } catch {
    return false;
  }
}

/** Payment providers: any document, XHR or fetch to them is treated as a payment step. */
export const PAYMENT_HOST =
  /(^|\.)(stripe\.com|adyen\.com|paypal\.com|paypalobjects\.com|braintreegateway\.com|checkout\.com|mollie\.com|payplug\.com|lyra\.com|sumup\.com|klarna\.com)$/i;

const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);
const REQUEST_TYPES = new Set(["document", "xhr", "fetch"]);
/** Reversible cart edits (add, change quantity), so the checkout journey can still be traced. */
const CART_EDIT_PATH = /(^|\/)(cart\/(add|change|update)(\.js)?|panier\/ajouter)\/?$/i;
const CART_EDIT_QUERY = /[?&](add-to-cart=|wc-ajax=add_to_cart(&|$))/i;
/** Hosted search services: they read with POST and never change anything. */
const READ_ONLY_POST_HOST = /(^|\.)(algolia\.net|algolianet\.com|algolia\.io|typesense\.net)$/i;

export interface MutationRequest {
  method: string;
  url: string;
  resourceType: string;
  /** The page the request belongs to. Cart edits are only allowed to the same host. */
  pageUrl?: string;
  /** The request body, used to tell a GraphQL query (a read) from a mutation. */
  body?: string | null;
}

/**
 * Whether a request would change server state (an order, a form, a payment). Fails closed:
 * an unreadable URL counts as a mutation.
 */
export function isMutation(req: MutationRequest): boolean {
  if (!REQUEST_TYPES.has(req.resourceType)) return false;
  let url: URL;
  try {
    url = new URL(req.url);
  } catch {
    return true;
  }
  if (PAYMENT_HOST.test(url.hostname)) return true;
  if (!MUTATING_METHODS.has(req.method.toUpperCase())) return false;
  if (READ_ONLY_POST_HOST.test(url.hostname) || isGraphqlQuery(req.body)) return false;
  return !(isCartEdit(url) && sameHost(url, req.pageUrl));
}

/**
 * Many storefronts read their catalogue with POSTed GraphQL queries. A body whose every
 * operation is a query (not a mutation) is a read. Anything unreadable stays blocked.
 */
export function isGraphqlQuery(body: string | null | undefined): boolean {
  if (!body) return false;
  let parsed: unknown;
  try {
    parsed = JSON.parse(body);
  } catch {
    return false;
  }
  const operations = Array.isArray(parsed) ? parsed : [parsed];
  return (
    operations.length > 0 &&
    operations.every((op) => {
      const query = (op as { query?: unknown } | null)?.query;
      return typeof query === "string" && !/(^|[}\s])mutation\b/.test(query.replace(/#.*$/gm, ""));
    })
  );
}

/**
 * Order placement on the common platforms, documented by each of them: always blocked in safe
 * mode, even during the add-to-cart click. Add-to-cart endpoints are separate on all of them.
 */
const ORDER_PATH = [
  /\/checkouts\/(c|cn|\d+)\//i, // Shopify checkout (any non-GET)
  /\/checkouts\/unstable\/graphql/i,
  /\/wc\/store(\/v\d+)?\/checkout(\/\d+)?\/?$/i, // WooCommerce Store API
  /\/checkout\/order-pay\//i,
  /\/V1\/(carts\/mine|guest-carts\/[^/]+)\/(payment-information|order)\/?$/i, // Magento REST
  /\/internalapi\/v1\/checkout\/order/i, // BigCommerce
  /\/v3\/checkouts\/[^/]+\/orders/i,
  /\/(store-api\/)?checkout\/order\/?$/i, // Shopware 6
  /CheckoutServices-PlaceOrder/i, // Salesforce SFRA
  /\/checkout\/orders\/v1\/.*\/orders/i,
  /\/store\/carts\/[^/]+\/complete\/?$/i, // Medusa
  /\/(me\/|in-store\/key=[^/]+\/)?orders(\/quotes)?\/?$/i, // commercetools, generic REST
  /place[-_]?order|submit[-_]?order|confirm[-_]?order/i,
];
const ORDER_QUERY = /[?&](wc-ajax=checkout(&|$)|rest_route=\/wc\/store(\/v\d+)?\/checkout)/i;
/** PrestaShop payment modules create the order on their validation page, even with a GET. */
const ORDER_ANY_METHOD = [/\/module\/[^/]+\/validation/i, /[?&]fc=module&.*controller=validation/i];
const ORDER_MUTATION =
  /\b(placeOrder|checkoutComplete\w*|completeCheckout|create(My)?OrderFromCart|orderCreateFromCheckout|SubmitForCompletion|addPaymentToOrder)\b/;

export function isOrderPlacement(req: Pick<MutationRequest, "method" | "url" | "body">): boolean {
  let url: URL;
  try {
    url = new URL(req.url);
  } catch {
    return true;
  }
  const target = `${url.pathname}${url.search}`;
  if (ORDER_ANY_METHOD.some((pattern) => pattern.test(target))) return true;
  if (req.method.toUpperCase() === "GET") return false;
  if (ORDER_PATH.some((pattern) => pattern.test(url.pathname)) || ORDER_QUERY.test(url.search))
    return true;
  const body = req.body ?? "";
  return body.includes("woocommerce_checkout_place_order") || ORDER_MUTATION.test(body);
}

export function isPaymentRequest(url: string): boolean {
  try {
    return PAYMENT_HOST.test(new URL(url).hostname);
  } catch {
    return true;
  }
}

function isCartEdit(url: URL): boolean {
  return CART_EDIT_PATH.test(url.pathname) || CART_EDIT_QUERY.test(url.search);
}

function sameHost(url: URL, pageUrl: string | undefined): boolean {
  if (!pageUrl) return true;
  try {
    return new URL(pageUrl).host === url.host;
  } catch {
    return false;
  }
}

export interface BlockedRequest {
  url: string;
  method: string;
  resourceType: string;
}

export interface RequestPolicy {
  blockMedia: boolean;
  /** Aborts requests that would change server state (see isMutation). */
  blockMutations?: boolean;
  /**
   * While it returns true, mutations go through, except payments. The tracer opens it only
   * for the click it knows adds to the cart: whatever endpoint the shop uses, that is reversible.
   */
  allowReversible?: () => boolean;
  /** Called with each request aborted by blockMutations. */
  onBlocked?: (blocked: BlockedRequest) => void;
}

export async function applyRequestPolicy(
  context: BrowserContext,
  options: RequestPolicy,
): Promise<void> {
  await context.route("**/*", (route) => {
    const request = route.request();
    const described = {
      method: request.method(),
      url: request.url(),
      resourceType: request.resourceType(),
      pageUrl: pageUrlOf(request),
      body: request.postData(),
    };
    if (
      options.blockMutations &&
      (isOrderPlacement(described) ||
        (isMutation(described) &&
          (isPaymentRequest(described.url) || !options.allowReversible?.())))
    ) {
      options.onBlocked?.({
        url: request.url(),
        method: request.method(),
        resourceType: request.resourceType(),
      });
      return route.abort("blockedbyclient");
    }
    return isBlocked(request.url(), request.resourceType(), options.blockMedia)
      ? route.abort()
      : route.continue();
  });
}

function pageUrlOf(request: Request): string | undefined {
  try {
    return request.frame().url();
  } catch {
    return undefined;
  }
}
