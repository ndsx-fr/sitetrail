import { describe, expect, test } from "bun:test";
import { isGraphqlQuery, isMutation, isOrderPlacement } from "../../src/browser/request-policy";

const shop = "https://shop.example.fr";

describe("isMutation", () => {
  test("treats a POST document as a mutation", () => {
    expect(isMutation({ method: "POST", url: `${shop}/contact`, resourceType: "document" })).toBe(
      true,
    );
  });

  test("lets a GET through", () => {
    expect(isMutation({ method: "GET", url: `${shop}/panier`, resourceType: "document" })).toBe(
      false,
    );
  });

  test("treats PUT fetch as a mutation and ignores script loads", () => {
    expect(isMutation({ method: "PUT", url: `${shop}/api/item`, resourceType: "fetch" })).toBe(
      true,
    );
    expect(isMutation({ method: "POST", url: `${shop}/app.js`, resourceType: "script" })).toBe(
      false,
    );
  });

  test("allows reversible cart edits on the same host", () => {
    const pageUrl = `${shop}/produit`;
    expect(
      isMutation({ method: "POST", url: `${shop}/cart/add.js`, resourceType: "fetch", pageUrl }),
    ).toBe(false);
    expect(
      isMutation({ method: "POST", url: `${shop}/cart/change`, resourceType: "fetch", pageUrl }),
    ).toBe(false);
    expect(
      isMutation({
        method: "POST",
        url: `${shop}/fr/panier/ajouter`,
        resourceType: "fetch",
        pageUrl,
      }),
    ).toBe(false);
    expect(
      isMutation({
        method: "POST",
        url: `${shop}/?wc-ajax=add_to_cart`,
        resourceType: "xhr",
        pageUrl,
      }),
    ).toBe(false);
    expect(
      isMutation({ method: "GET", url: `${shop}/?add-to-cart=12`, resourceType: "document" }),
    ).toBe(false);
  });

  test("does not allow a cart path on another host", () => {
    expect(
      isMutation({
        method: "POST",
        url: "https://other.example.com/cart/add.js",
        resourceType: "fetch",
        pageUrl: `${shop}/produit`,
      }),
    ).toBe(true);
  });

  test("does not confuse cart-like paths with cart edits", () => {
    expect(
      isMutation({ method: "POST", url: `${shop}/cart/addresses`, resourceType: "fetch" }),
    ).toBe(true);
  });

  test("treats any request to a payment host as a mutation, but not its scripts", () => {
    expect(
      isMutation({
        method: "POST",
        url: "https://api.stripe.com/v1/charges",
        resourceType: "fetch",
      }),
    ).toBe(true);
    expect(
      isMutation({ method: "GET", url: "https://api.stripe.com/v1/x", resourceType: "xhr" }),
    ).toBe(true);
    expect(
      isMutation({ method: "GET", url: "https://js.stripe.com/v3/", resourceType: "script" }),
    ).toBe(false);
    expect(
      isMutation({
        method: "GET",
        url: "https://www.paypal.com/checkout",
        resourceType: "document",
      }),
    ).toBe(true);
  });

  test("fails closed on an unreadable URL", () => {
    expect(isMutation({ method: "POST", url: "not a url", resourceType: "document" })).toBe(true);
  });
});

describe("read-only POSTs", () => {
  const shop = "https://shop.example.com";
  const post = (url: string, body?: string) =>
    isMutation({ method: "POST", url, resourceType: "fetch", pageUrl: shop, body });

  test("lets GraphQL queries through and blocks mutations", () => {
    expect(
      post(`${shop}/api/graphql`, JSON.stringify({ query: "query Product { product { id } }" })),
    ).toBe(false);
    expect(post(`${shop}/api/graphql`, JSON.stringify({ query: "{ shop { name } }" }))).toBe(false);
    expect(
      post(`${shop}/api/graphql`, JSON.stringify({ query: "mutation { cartCreate { id } }" })),
    ).toBe(true);
    expect(
      post(
        `${shop}/api/graphql`,
        JSON.stringify([{ query: "query A { a }" }, { query: "mutation B { b }" }]),
      ),
    ).toBe(true);
  });

  test("blocks bodies it cannot read", () => {
    expect(post(`${shop}/api/graphql`, "name=x&email=y")).toBe(true);
    expect(post(`${shop}/api/graphql`, JSON.stringify({ operationName: "Op" }))).toBe(true);
    expect(post(`${shop}/api/graphql`)).toBe(true);
  });

  test("lets hosted search services through", () => {
    expect(post("https://abc-dsn.algolia.net/1/indexes/*/queries", "{}")).toBe(false);
  });

  test("isGraphqlQuery ignores the word mutation in comments and names", () => {
    expect(isGraphqlQuery(JSON.stringify({ query: "# no mutation here\nquery { a }" }))).toBe(true);
    expect(isGraphqlQuery(JSON.stringify({ query: "query mutationLog { a }" }))).toBe(true);
    expect(isGraphqlQuery("[]")).toBe(false);
  });
});

describe("isOrderPlacement", () => {
  const shop = "https://shop.example.com";
  const post = (path: string, body = "") =>
    isOrderPlacement({ method: "POST", url: `${shop}${path}`, body });

  test("recognizes each platform's order endpoint", () => {
    for (const path of [
      "/?wc-ajax=checkout",
      "/wp-json/wc/store/v1/checkout",
      "/?rest_route=/wc/store/v1/checkout",
      "/rest/default/V1/guest-carts/abc123/payment-information",
      "/rest/V1/carts/mine/payment-information",
      "/internalapi/v1/checkout/order",
      "/checkout/order",
      "/store-api/checkout/order",
      "/on/demandware.store/Sites-RefArch-Site/en_US/CheckoutServices-PlaceOrder",
      "/store/carts/cart_01/complete",
      "/me/orders",
      "/checkouts/cn/Z2NwLWV1/submit",
      "/api/place-order",
    ]) {
      expect(post(path)).toBe(true);
    }
  });

  test("recognizes order mutations and place-order form fields in the body", () => {
    expect(
      post("/graphql", JSON.stringify({ query: "mutation { placeOrder(input: {}) { id } }" })),
    ).toBe(true);
    expect(
      post(
        "/graphql",
        JSON.stringify({ query: "mutation { checkoutComplete(id: 1) { order { id } } }" }),
      ),
    ).toBe(true);
    expect(post("/checkout", "billing_email=a&woocommerce_checkout_place_order=1")).toBe(true);
  });

  test("blocks a PrestaShop payment validation page even with a GET", () => {
    expect(
      isOrderPlacement({ method: "GET", url: `${shop}/module/ps_wirepayment/validation` }),
    ).toBe(true);
  });

  test("leaves add-to-cart, cart and checkout pages alone", () => {
    for (const path of [
      "/cart/add.js",
      "/?wc-ajax=add_to_cart",
      "/wp-json/wc/store/v1/cart/add-item",
      "/checkout/cart/add/uenc/aHR0cA,,/product/12/",
      "/checkout/line-item/add",
      "/rest/V1/guest-carts/abc/set-payment-information",
      "/rest/V1/guest-carts/abc/shipping-information",
      "/store/carts/cart_01/line-items",
    ]) {
      expect(post(path)).toBe(false);
    }
    expect(
      post(
        "/graphql",
        JSON.stringify({ query: "mutation { cartLinesAdd(cartId: 1) { cart { id } } }" }),
      ),
    ).toBe(false);
    expect(isOrderPlacement({ method: "GET", url: `${shop}/checkout/order` })).toBe(false);
  });
});
