import type { ElementInfo, FormInfo } from "../core/types";

export interface ExtractResult {
  title: string;
  lang: string;
  elements: ElementInfo[];
  forms: FormInfo[];
  links: string[];
  captcha: boolean;
  hoverOnlyMenus: string[];
  docWidth: number;
  docHeight: number;
  canonical: string;
  robotsMeta: string;
  productData: boolean;
}

/**
 * Runs inside the page (serialized by Playwright): it must stay self-contained,
 * with no imports or closures. One call collects everything detectors need.
 */
export function extractPage(): ExtractResult {
  const clean = (s: string | null | undefined) => (s ?? "").replace(/\s+/g, " ").trim();
  const MAX_ELEMENTS = 1500;

  // Shop platforms ship these hooks in their themes (Shopify, WooCommerce, Magento, PrestaShop,
  // BigCommerce, OpenCart, Snipcart, ...): they stay the same whatever the store's language.
  const ADD_TO_CART_MARKERS = [
    "#product-addtocart-button",
    ".tocart",
    '[data-button-action="add-to-cart"]',
    "[data-add-to-cart]",
    "form[data-add-to-cart] [type=submit]",
    ".single_add_to_cart_button",
    ".add_to_cart_button",
    ".ajax_add_to_cart",
    'button[name="add-to-cart"]',
    ".add-to-cart[data-pid]",
    ".snipcart-add-item",
    "product-form [type=submit]",
    'form[action*="/cart/add"] [type=submit]',
    'form[action*="/cart/add"] button[name="add"]',
    '[data-action="add-to-cart"]',
  ];
  // Confirm buttons of the payment step: never a way into checkout, even with a checkout-like class.
  const PLACE_ORDER_MARKERS = [
    "#place_order",
    '[name="woocommerce_checkout_place_order"]',
    ".place-order",
    "#payment-confirmation",
  ];
  const CHECKOUT_MARKERS = [
    '[name="checkout"]',
    "#top-cart-btn-checkout",
    '[data-role="proceed-to-checkout"]',
    ".checkout-button",
    ".wc-block-cart__submit-button",
    ".checkout-btn",
    ".begin-checkout-btn",
    'a[href$="/commerce/goto-checkout"]',
    'a[href*="/checkout"]:not([href$="/checkout/cart"]):not([href$="/checkout/cart/"])',
  ];
  const CART_MARKERS = [
    "#cart-icon-bubble",
    ".minicart-link",
    "a.showcart",
    ".wc-forward",
    ".added_to_cart",
    'a[href$="/cart"]',
    'a[href*="/cart?"]',
    'a[href$="/cart.php"]',
    'a[href*="controller=cart"]',
    'a[href$="/checkout/cart"]',
    'a[href$="/checkout/cart/"]',
  ];

  const cssPath = (el: Element): string => {
    if (el.id && /^[A-Za-z][\w-]*$/.test(el.id)) return `#${el.id}`;
    const parts: string[] = [];
    let node: Element | null = el;
    while (node && node !== document.documentElement && parts.length < 5) {
      if (node.id && /^[A-Za-z][\w-]*$/.test(node.id)) {
        parts.unshift(`#${node.id}`);
        break;
      }
      const tag = node.tagName.toLowerCase();
      const parent: Element | null = node.parentElement;
      if (!parent) {
        parts.unshift(tag);
        break;
      }
      const same = Array.from(parent.children).filter((c) => c.tagName === node?.tagName);
      parts.unshift(same.length > 1 ? `${tag}:nth-of-type(${same.indexOf(node) + 1})` : tag);
      node = parent;
    }
    return parts.join(" > ");
  };

  // "Visually hidden" (sr-only) elements such as skip links are clipped to 1px: not on screen.
  const isVisible = (el: Element): boolean => {
    const style = getComputedStyle(el);
    if (style.display === "none" || style.visibility === "hidden" || Number(style.opacity) === 0) {
      return false;
    }
    const r = el.getBoundingClientRect();
    return r.width > 1 && r.height > 1;
  };

  // Honeypots and decoys: hidden from assistive tech on purpose, never meant to be filled.
  const isDecoy = (el: Element): boolean => Boolean(el.closest('[aria-hidden="true"], [inert]'));

  const textOf = (ids: string) =>
    clean(
      ids
        .split(/\s+/)
        .map((id) => document.getElementById(id)?.textContent ?? "")
        .join(" "),
    );

  const implicitRole = (el: Element): string => {
    const explicit = el.getAttribute("role");
    if (explicit) return explicit.split(" ")[0] ?? "";
    const tag = el.tagName.toLowerCase();
    const type = (el.getAttribute("type") ?? "").toLowerCase();
    if (tag === "a") return el.hasAttribute("href") ? "link" : "";
    if (tag === "button") return "button";
    if (tag === "select") return el.hasAttribute("multiple") ? "listbox" : "combobox";
    if (tag === "textarea") return "textbox";
    if (tag === "input") {
      if (["submit", "button", "reset", "image"].includes(type)) return "button";
      if (type === "checkbox") return "checkbox";
      if (type === "radio") return "radio";
      if (type === "search") return "searchbox";
      if (type === "range") return "slider";
      if (type === "number") return "spinbutton";
      return "textbox";
    }
    return "";
  };

  const accessibleName = (el: Element): [string, ElementInfo["nameSource"]] => {
    const label = clean(el.getAttribute("aria-label"));
    if (label) return [label, "aria"];
    const labelledBy = el.getAttribute("aria-labelledby");
    if (labelledBy) {
      const text = textOf(labelledBy);
      if (text) return [text, "aria"];
    }
    const tag = el.tagName.toLowerCase();
    const type = (el.getAttribute("type") ?? "").toLowerCase();
    if (tag === "input" && ["submit", "button", "reset"].includes(type)) {
      const value = clean((el as HTMLInputElement).value);
      if (value) return [value, "content"];
    }
    if (tag === "input" || tag === "select" || tag === "textarea") {
      const labels = (el as HTMLInputElement).labels;
      if (labels && labels.length > 0) {
        const text = clean(Array.from(labels, (l) => l.textContent).join(" "));
        if (text) return [text, "label"];
      }
      const title = clean(el.getAttribute("title"));
      if (title) return [title, "title"];
      const placeholder = clean(el.getAttribute("placeholder"));
      if (placeholder) return [placeholder, "placeholder"];
      return ["", "none"];
    }
    if (tag === "img") {
      const alt = clean(el.getAttribute("alt"));
      return alt ? [alt, "alt"] : ["", "none"];
    }
    const content = clean(el.textContent);
    if (content) return [content.slice(0, 120), "content"];
    const alt = Array.from(el.querySelectorAll("img[alt], svg title, [aria-label]"))
      .map((n) => clean(n.getAttribute("alt") ?? n.getAttribute("aria-label") ?? n.textContent))
      .find(Boolean);
    if (alt) return [alt, "alt"];
    const title = clean(el.getAttribute("title"));
    if (title) return [title, "title"];
    return ["", "none"];
  };

  const visibleTextOf = (el: Element): string => {
    const tag = el.tagName.toLowerCase();
    if (tag === "input") {
      const type = (el.getAttribute("type") ?? "").toLowerCase();
      return ["submit", "button", "reset"].includes(type)
        ? clean((el as HTMLInputElement).value)
        : "";
    }
    // biome-ignore lint/performance/useDomNodeTextContent: rendered text is what pixel agents see.
    return clean((el as HTMLElement).innerText).slice(0, 120);
  };

  const viewportW = window.innerWidth;
  const viewportH = window.innerHeight;
  const scrollX = window.scrollX;
  const scrollY = window.scrollY;

  const isOccluded = (el: Element, r: DOMRect): boolean => {
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    if (cx < 0 || cy < 0 || cx > viewportW || cy > viewportH) return false;
    const hit = document.elementFromPoint(cx, cy);
    if (!hit) return false;
    return hit !== el && !el.contains(hit) && !hit.contains(el);
  };

  const forms = Array.from(document.forms);
  const formIndexOf = (el: Element): number => {
    const form = (el as HTMLInputElement).form ?? el.closest("form");
    return form ? forms.indexOf(form) : -1;
  };

  const commerceOf = (el: Element): ElementInfo["commerce"] => {
    const matchesAny = (selectors: readonly string[]) => selectors.some((sel) => el.matches(sel));
    if (matchesAny(ADD_TO_CART_MARKERS)) return "add-to-cart";
    if (PLACE_ORDER_MARKERS.some((sel) => el.closest(sel))) return "";
    if (matchesAny(CHECKOUT_MARKERS)) return "checkout";
    if (matchesAny(CART_MARKERS)) return "cart";
    return "";
  };

  const SEMANTIC =
    'a[href],button,input:not([type="hidden"]),select,textarea,summary,[role="button"],[role="link"],[role="menuitem"],[role="tab"],[role="checkbox"],[role="switch"],[onclick],[tabindex]:not([tabindex="-1"])';
  const candidates = new Set<Element>(Array.from(document.querySelectorAll(SEMANTIC)));
  for (const el of Array.from(document.querySelectorAll("div,span,li,img,svg,i,p"))) {
    if (candidates.size > MAX_ELEMENTS) break;
    if (el.closest(SEMANTIC)) continue;
    const cursor = getComputedStyle(el).cursor;
    if (cursor !== "pointer") continue;
    const parent = el.parentElement;
    if (parent && getComputedStyle(parent).cursor === "pointer") continue;
    candidates.add(el);
  }

  const elements: ElementInfo[] = [];
  for (const el of candidates) {
    if (elements.length >= MAX_ELEMENTS) break;
    const tag = el.tagName.toLowerCase();
    const role = implicitRole(el);
    const nonSemantic =
      !role && !["a", "button", "input", "select", "textarea", "summary"].includes(tag);
    const [name, nameSource] = accessibleName(el);
    const r = el.getBoundingClientRect();
    const visible = isVisible(el);
    const inViewport =
      visible && r.bottom > 0 && r.right > 0 && r.top < viewportH && r.left < viewportW;
    elements.push({
      tag,
      type: (el.getAttribute("type") ?? "").toLowerCase(),
      role: role || "generic",
      name,
      nameSource,
      text: visible ? visibleTextOf(el) : "",
      css: cssPath(el),
      href: tag === "a" ? ((el as HTMLAnchorElement).href ?? "") : "",
      visible,
      inViewport,
      occluded: inViewport ? isOccluded(el, r) : false,
      nonSemanticClickable: nonSemantic,
      rect: {
        x: Math.round(r.left + scrollX),
        y: Math.round(r.top + scrollY),
        width: Math.round(r.width),
        height: Math.round(r.height),
      },
      formIndex: formIndexOf(el),
      commerce: commerceOf(el),
    });
  }

  const formInfos: FormInfo[] = forms.map((form, index) => {
    const fields = Array.from(form.elements)
      .filter((f) => {
        const tag = f.tagName.toLowerCase();
        const type = (f.getAttribute("type") ?? "text").toLowerCase();
        if (tag === "input")
          return !["hidden", "submit", "button", "reset", "image"].includes(type);
        return tag === "select" || tag === "textarea";
      })
      .filter((f) => isVisible(f) && !isDecoy(f))
      .map((f) => {
        const [name] = accessibleName(f);
        return {
          tag: f.tagName.toLowerCase(),
          type: (f.getAttribute("type") ?? (f.tagName === "INPUT" ? "text" : "")).toLowerCase(),
          role: implicitRole(f),
          name,
          text: "",
          css: cssPath(f),
          fieldName: f.getAttribute("name") ?? f.id ?? "",
          autocomplete: (f.getAttribute("autocomplete") ?? "").trim().toLowerCase(),
          required: (f as HTMLInputElement).required || f.getAttribute("aria-required") === "true",
          options:
            f.tagName === "SELECT"
              ? Array.from((f as HTMLSelectElement).options, (o) => o.value).slice(0, 20)
              : [],
        };
      });
    const submitEl =
      form.querySelector('button[type="submit"], input[type="submit"], input[type="image"]') ??
      form.querySelector("button:not([type]), button:not([type='button']):not([type='reset'])") ??
      form.querySelector("button, [role='button']");
    let submit = null;
    if (submitEl) {
      const [name] = accessibleName(submitEl);
      submit = {
        role: implicitRole(submitEl) || "generic",
        name,
        text: visibleTextOf(submitEl),
        css: cssPath(submitEl),
      };
    }
    return {
      index,
      css: cssPath(form),
      action: form.getAttribute("action") ?? "",
      method: (form.getAttribute("method") ?? "get").toLowerCase(),
      fields,
      submit,
      controlNames: Array.from(form.elements)
        .filter((el) => {
          const type = (el.getAttribute("type") ?? "").toLowerCase();
          return type === "hidden" || type === "submit" || el.tagName === "BUTTON";
        })
        .map((el) => el.getAttribute("name") ?? "")
        .filter(Boolean),
      text: clean(form.textContent).slice(0, 300),
    };
  });

  const hoverOnlyMenus: string[] = [];
  for (const sheet of Array.from(document.styleSheets)) {
    let rules: CSSRuleList;
    try {
      rules = sheet.cssRules;
    } catch {
      continue;
    }
    for (const rule of Array.from(rules)) {
      if (hoverOnlyMenus.length >= 5) break;
      const style = (rule as CSSStyleRule).style;
      const selector = (rule as CSSStyleRule).selectorText;
      if (!style || !selector || !/:hover[\s>+~]/.test(selector)) continue;
      const reveals =
        (style.display && style.display !== "none") ||
        style.visibility === "visible" ||
        style.opacity === "1";
      if (!reveals) continue;
      for (const part of selector.split(",")) {
        if (!/:hover[\s>+~]/.test(part)) continue;
        const base = part.replace(/:hover/g, "").trim();
        let hidden: Element[] = [];
        try {
          hidden = Array.from(document.querySelectorAll(base)).filter((n) => !isVisible(n));
        } catch {
          continue;
        }
        if (hidden.some((n) => n.querySelector("a[href], button"))) {
          hoverOnlyMenus.push(part.trim());
          break;
        }
      }
    }
  }

  const captcha = Boolean(
    document.querySelector(
      'iframe[src*="recaptcha"], iframe[src*="hcaptcha"], iframe[src*="challenges.cloudflare.com"], .g-recaptcha, .h-captcha, .cf-turnstile, [class*="captcha" i], [id*="captcha" i]',
    ),
  );

  // rel=nofollow/ugc/sponsored: search engines treat them as "do not follow", so does the crawl.
  const links = Array.from(document.querySelectorAll("a[href]"))
    .filter((a) => !/\b(nofollow|ugc|sponsored)\b/i.test(a.getAttribute("rel") ?? ""))
    .map((a) => (a as HTMLAnchorElement).href);

  const canonical =
    (document.querySelector('link[rel~="canonical" i][href]') as HTMLLinkElement | null)?.href ??
    "";
  const robotsMeta = Array.from(
    document.querySelectorAll('meta[name="robots" i], meta[name="googlebot" i]'),
    (m) => m.getAttribute("content") ?? "",
  ).join(",");
  const isProductType = (value: unknown): boolean =>
    value === "Product" ||
    (Array.isArray(value) && value.some((v) => v === "Product")) ||
    (typeof value === "string" && /schema\.org\/Product$/i.test(value));
  const hasProduct = (node: unknown, depth = 0): boolean => {
    if (!node || typeof node !== "object" || depth > 6) return false;
    if (Array.isArray(node)) return node.some((n) => hasProduct(n, depth + 1));
    const record = node as Record<string, unknown>;
    return (
      isProductType(record["@type"]) ||
      Object.values(record).some((v) => typeof v === "object" && hasProduct(v, depth + 1))
    );
  };
  const productData =
    Boolean(document.querySelector('[itemtype*="schema.org/Product" i]')) ||
    Array.from(document.querySelectorAll('script[type="application/ld+json"]')).some((script) => {
      try {
        return hasProduct(JSON.parse(script.textContent ?? ""));
      } catch {
        return false;
      }
    });

  return {
    title: clean(document.title),
    lang: clean(document.documentElement.getAttribute("lang")),
    elements,
    forms: formInfos,
    links,
    captcha,
    hoverOnlyMenus,
    docWidth: document.documentElement.scrollWidth,
    docHeight: document.documentElement.scrollHeight,
    canonical,
    robotsMeta,
    productData,
  };
}

/** Marks the best button of a cookie/consent banner, preferring "reject". In-page. */
export function markConsentButton(): { found: boolean; text: string } {
  const BANNER =
    '[id*="cookie" i], [class*="cookie" i], [id*="consent" i], [class*="consent" i], [id*="gdpr" i], [class*="gdpr" i], [aria-label*="cookie" i], #onetrust-banner-sdk, #didomi-host, #axeptio_overlay, #tarteaucitronRoot, #CybotCookiebotDialog';
  const REJECT =
    /(refuser|tout refuser|reject|decline|deny|continuer sans accepter|necessary only|essentiels? uniquement)/i;
  const ACCEPT =
    /(accept|accepter|tout accepter|j'accepte|agree|allow|autoriser|ok|compris|got it)/i;
  const visible = (el: Element) => {
    const s = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    return s.display !== "none" && s.visibility !== "hidden" && r.width > 0 && r.height > 0;
  };
  const banners = Array.from(document.querySelectorAll(BANNER)).filter(visible);
  for (const banner of banners) {
    const buttons = Array.from(
      banner.querySelectorAll(
        "button, a, [role='button'], input[type='button'], input[type='submit']",
      ),
    ).filter(visible);
    const label = (b: Element) =>
      (b.textContent || (b as HTMLInputElement).value || b.getAttribute("aria-label") || "").trim();
    const choice =
      buttons.find((b) => REJECT.test(label(b))) ?? buttons.find((b) => ACCEPT.test(label(b)));
    if (choice) {
      choice.setAttribute("data-sitetrail-consent", "1");
      return {
        found: true,
        text: (banner.textContent ?? "").replace(/\s+/g, " ").trim().slice(0, 160),
      };
    }
  }
  return { found: false, text: "" };
}
