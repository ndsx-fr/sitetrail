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
  /** Called with each request aborted by blockMutations. */
  onBlocked?: (blocked: BlockedRequest) => void;
}

export async function applyRequestPolicy(
  context: BrowserContext,
  options: RequestPolicy,
): Promise<void> {
  await context.route("**/*", (route) => {
    const request = route.request();
    if (
      options.blockMutations &&
      isMutation({
        method: request.method(),
        url: request.url(),
        resourceType: request.resourceType(),
        pageUrl: pageUrlOf(request),
        body: request.postData(),
      })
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
