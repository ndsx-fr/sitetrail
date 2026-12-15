import { ADDRESS_TOKENS, autofillToken, isPaymentToken } from "../core/autofill";
import type {
  ElementInfo,
  FieldInfo,
  Flow,
  FlowEntry,
  FlowKind,
  FormInfo,
  PageSnapshot,
  Target,
} from "../core/types";
import { normalizeUrl } from "../core/url";
import { hasCalendar } from "./calendar";
import {
  ADD_TO_CART,
  BOOKING_WORDS,
  CTA_VOCABULARY,
  GOALS,
  QUOTE_WORDS,
  SIGNUP_WORDS,
} from "./vocabulary";

export interface FlowDiscoverer {
  discover(pages: readonly PageSnapshot[]): Flow[];
}

const SEARCH_NAMES = /^(q|s|search|query|recherche|keywords?)$/i;
const ADDRESS_FIELD =
  /(address|adresse|street|rue|postal|postcode|zip|code-?postal|city|ville|country|pays|shipping|billing|livraison|facturation)/i;

export function classifyForm(
  form: FormInfo,
  page: Pick<PageSnapshot, "url" | "title">,
): FlowKind | null {
  const fields = form.fields;
  if (fields.length === 0) return null;
  const tokens = fields.map((f) => autofillToken(f.autocomplete));
  if (tokens.includes("new-password")) return "signup";
  if (tokens.includes("current-password")) return "login";
  if (tokens.some(isPaymentToken)) return "checkout";

  const types = fields.map((f) => f.type);
  const passwords = types.filter((t) => t === "password").length;
  const hasEmail = fields.some(
    (f, index) =>
      f.type === "email" ||
      tokens[index] === "email" ||
      /e-?mail|courriel/i.test(`${f.fieldName} ${f.name}`),
  );
  const hasTel = fields.some((f, index) => f.type === "tel" || tokens[index]?.startsWith("tel"));
  const hasTextarea = fields.some((f) => f.tag === "textarea");
  const context = `${page.url} ${page.title} ${form.text} ${form.submit?.name ?? ""}`;
  const textual = fields.filter(
    (f) => f.tag !== "select" && !["checkbox", "radio"].includes(f.type),
  );

  if (
    passwords >= 2 ||
    (passwords === 1 && (fields.length >= 4 || SIGNUP_WORDS.test(form.submit?.name ?? "")))
  ) {
    return "signup";
  }
  if (passwords === 1) return "login";
  if (
    textual.length === 1 &&
    textual.some(
      (f) => f.type === "search" || f.role === "searchbox" || SEARCH_NAMES.test(f.fieldName),
    )
  ) {
    return "search";
  }
  if (hasEmail && textual.length === 1) return "newsletter";
  if (
    fields.some((f) => ["date", "datetime-local", "time"].includes(f.type)) ||
    BOOKING_WORDS.test(context)
  ) {
    if (hasEmail || hasTel) return "booking";
  }
  const addressFields = fields.filter(
    (f, index) =>
      ADDRESS_TOKENS.has(tokens[index] ?? "") ||
      ADDRESS_FIELD.test(`${f.fieldName} ${f.name} ${f.type === "text" ? "" : f.type}`),
  ).length;
  if (addressFields >= 2 && (hasEmail || hasTel)) return "checkout";
  if (QUOTE_WORDS.test(context) && (hasEmail || hasTextarea)) return "quote";
  if (hasEmail && hasTextarea) return "contact";
  return null;
}

/** A link to a #fragment of the page it is on (table of contents, heading anchor) is not an action. */
function isSamePageAnchor(el: ElementInfo, pageUrl: string): boolean {
  if (!el.href.includes("#")) return false;
  return el.href.split("#")[0] === pageUrl.split("#")[0];
}

function ctaKind(el: ElementInfo, pageUrl: string): FlowKind | null {
  if (!el.visible || el.formIndex >= 0) return null;
  if (!["link", "button", "generic"].includes(el.role)) return null;
  if (el.role === "link" && isSamePageAnchor(el, pageUrl)) return null;
  const label = el.name || el.text;
  if (!label || label.length > 60) return null;
  return CTA_VOCABULARY.find((v) => v.pattern.test(label))?.kind ?? null;
}

function formSignature(form: FormInfo): string {
  return form.fields.map((f) => `${f.tag}:${f.type}:${f.fieldName}`).join("|");
}

const target = (el: ElementInfo) => ({ role: el.role, name: el.name, text: el.text, css: el.css });

const SHOPIFY_CART_ADD = /\/cart\/add(\.js)?(?=[?#]|$)/i;
const FRENCH_CART_ADD = /\/panier\/ajouter(?=[/?#]|$)/i;
const WOOCOMMERCE_ADD = /[?&]add-to-cart=/i;
const PRESTASHOP_CART = /[?&]controller=cart(?=[&#]|$)/i;
const PRESTASHOP_ADD = /[?&]add=1(?=[&#]|$)/i;

/** Hidden inputs are not in `form.fields` (see extract.ts), so the Shopify "id" check only matches a visible field. */
export function isAddToCartForm(form: FormInfo): boolean {
  const action = form.action;
  if (SHOPIFY_CART_ADD.test(action) || FRENCH_CART_ADD.test(action)) return true;
  if (WOOCOMMERCE_ADD.test(action)) return true;
  if (PRESTASHOP_CART.test(action) && PRESTASHOP_ADD.test(action)) return true;
  const names = [...form.fields.map((f) => f.fieldName), ...form.controlNames];
  if (names.includes("add-to-cart")) return true;
  return names.includes("add") && names.includes("id");
}

function asksForPersonalData(field: FieldInfo): boolean {
  return (
    field.tag === "textarea" ||
    ["email", "tel", "password"].includes(field.type) ||
    autofillToken(field.autocomplete) !== ""
  );
}

function productFormSubmit(page: PageSnapshot): Target | null {
  if (!page.productData) return null;
  // an add-to-cart form never asks who you are: one that does is a request, and would be sent
  const candidates = page.forms.filter(
    (f) =>
      f.submit &&
      f.fields.some((field) => field.tag === "select" || field.type === "number") &&
      !f.fields.some(asksForPersonalData) &&
      classifyForm(f, page) === null,
  );
  return candidates.length === 1 ? (candidates[0]?.submit ?? null) : null;
}

function purchaseFlow(page: PageSnapshot, cta: Target): Flow {
  return {
    id: "",
    kind: "checkout",
    goal: GOALS.checkout,
    startUrl: page.url,
    formIndex: -1,
    cta,
    addsToCart: true,
    route: [],
  };
}

/** The first product page with an "add to cart" control: where a purchase starts. */
function purchaseJourney(pages: readonly PageSnapshot[]): Flow | null {
  for (const page of pages) {
    const marked = page.elements.find((el) => el.visible && el.commerce === "add-to-cart");
    if (marked) return purchaseFlow(page, target(marked));
  }
  for (const page of pages) {
    const form = page.forms.find((f) => f.submit && isAddToCartForm(f));
    if (form?.submit) return purchaseFlow(page, form.submit);
  }
  for (const page of pages) {
    const button = page.elements.find(
      (el) => el.visible && el.formIndex < 0 && ADD_TO_CART.test(el.name || el.text),
    );
    if (button) return purchaseFlow(page, target(button));
  }
  // inside a <form> (common on Shopify and WooCommerce): still a product page
  for (const page of pages) {
    const form = page.forms.find(
      (f) => f.submit && ADD_TO_CART.test(f.submit.name || f.submit.text),
    );
    if (form?.submit) return purchaseFlow(page, form.submit);
  }
  for (const page of pages) {
    const submit = productFormSubmit(page);
    if (submit) return purchaseFlow(page, submit);
  }
  return null;
}

function withoutQuery(url: string): string {
  const stripped = new URL(url);
  stripped.search = "";
  stripped.hash = "";
  return stripped.toString();
}

/** The first visible link or button, outside the calendar page itself, that leads to it. */
function linkToCalendar(
  calendarUrl: string,
  pages: readonly PageSnapshot[],
): { page: PageSnapshot; el: ElementInfo } | null {
  const wanted = withoutQuery(calendarUrl);
  for (const page of pages) {
    if (withoutQuery(page.url) === wanted) continue;
    const origin = new URL(page.url).origin;
    for (const el of page.elements) {
      if (!el.visible || el.formIndex >= 0 || !el.href) continue;
      if (!["link", "button"].includes(el.role)) continue;
      const next = normalizeUrl(el.href, page.url, origin);
      if (next && withoutQuery(next) === wanted) return { page, el };
    }
  }
  return null;
}

/**
 * Booking on a page without a form: a calendar of date buttons (holiday rentals, tables).
 * The flow starts at the link that leads to the calendar. Without such a link the tracer
 * has nothing to click, so no flow is produced.
 */
function calendarJourney(pages: readonly PageSnapshot[]): Flow | null {
  for (const page of pages) {
    if (!hasCalendar(page)) continue;
    const link = linkToCalendar(page.url, pages);
    if (!link) continue;
    return {
      id: "",
      kind: "booking",
      goal: GOALS.booking,
      startUrl: link.page.url,
      formIndex: -1,
      cta: target(link.el),
      route: [],
    };
  }
  return null;
}

/** Shortest chain of visible links from the home page to `url`, as a visitor would click. */
export function routeTo(url: string, pages: readonly PageSnapshot[]): FlowEntry[] {
  const home = pages[0];
  if (!home || home.url === url) return [];
  const origin = new URL(home.url).origin;
  const byUrl = new Map(pages.map((p) => [p.url, p]));
  const cameFrom = new Map<string, FlowEntry>();
  const queue = [home.url];
  const visited = new Set(queue);
  while (queue.length > 0) {
    const current = queue.shift() as string;
    const page = byUrl.get(current);
    if (!page) continue;
    for (const el of page.elements) {
      if (!el.visible || el.role !== "link" || !el.href || !el.name) continue;
      const next = normalizeUrl(el.href, current, origin);
      if (!next || visited.has(next)) continue;
      visited.add(next);
      cameFrom.set(next, { url: current, target: target(el) });
      if (next === url) return unwind(url, cameFrom);
      queue.push(next);
    }
  }
  return [];
}

function unwind(url: string, cameFrom: Map<string, FlowEntry>): FlowEntry[] {
  const route: FlowEntry[] = [];
  for (let step = cameFrom.get(url); step; step = cameFrom.get(step.url)) route.unshift(step);
  return route;
}

/** Deterministic, offline discovery. See docs/adr/0007-heuristic-discovery-first.md. */
export class HeuristicDiscoverer implements FlowDiscoverer {
  discover(pages: readonly PageSnapshot[]): Flow[] {
    const flows: Flow[] = [];
    const seenForms = new Set<string>();
    const formKinds = new Set<FlowKind>();

    // a purchase is traced end to end from the product, which covers the checkout form too
    const purchase = purchaseJourney(pages);
    if (purchase) {
      flows.push(purchase);
      formKinds.add("checkout");
    }

    for (const page of pages) {
      for (const form of page.forms) {
        const kind = classifyForm(form, page);
        if (!kind || (kind === "checkout" && purchase)) continue;
        const signature = `${kind}#${formSignature(form)}`;
        if (seenForms.has(signature)) continue;
        seenForms.add(signature);
        formKinds.add(kind);
        flows.push({
          id: "",
          kind,
          goal: GOALS[kind],
          startUrl: page.url,
          formIndex: form.index,
          cta: null,
          route: [],
        });
      }
    }

    const ctaKinds = new Set<FlowKind>();
    for (const page of pages) {
      for (const el of page.elements) {
        const kind = ctaKind(el, page.url);
        if (!kind || formKinds.has(kind) || ctaKinds.has(kind)) continue;
        if (
          el.href &&
          pages.some(
            (p) => p.url === el.href.split("#")[0] && p.forms.some((f) => classifyForm(f, p)),
          )
        ) {
          continue;
        }
        ctaKinds.add(kind);
        flows.push({
          id: "",
          kind,
          goal: GOALS[kind],
          startUrl: page.url,
          formIndex: -1,
          cta: target(el),
          route: [],
        });
      }
    }

    if (!flows.some((flow) => flow.kind === "booking")) {
      const calendar = calendarJourney(pages);
      if (calendar) flows.push(calendar);
    }

    const counts = new Map<FlowKind, number>();
    return flows.map((flow) => {
      const n = (counts.get(flow.kind) ?? 0) + 1;
      counts.set(flow.kind, n);
      return {
        ...flow,
        id: n === 1 ? flow.kind : `${flow.kind}-${n}`,
        route: routeTo(flow.startUrl, pages),
      };
    });
  }
}
