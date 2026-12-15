import { join } from "node:path";
import type { BrowserContext, Page } from "playwright";
import type { BrowserProvider } from "../browser/browser";
import type { BlockedRequest } from "../browser/request-policy";
import { settle } from "../browser/settle";
import { autofillToken, isPaymentToken } from "../core/autofill";
import type { Logger } from "../core/logger";
import { mapPool } from "../core/pool";
import type {
  ElementInfo,
  FieldInfo,
  Finding,
  FindingDraft,
  Flow,
  PageSnapshot,
  Step,
  TracedFlow,
} from "../core/types";
import { normalizeUrl } from "../core/url";
import { extractPage } from "../crawl/extract";
import { dismissConsent, navigate, takeScreenshot } from "../crawl/page-reader";
import { classifyForm } from "../discover/discoverer";
import { ADD_TO_CART, GO_TO_CHECKOUT, IRREVERSIBLE, VIEW_CART } from "../discover/vocabulary";
import { fakeValue } from "./fake-data";
import { locate } from "./locate";

export interface TraceOptions {
  allowSubmit: boolean;
  concurrency: number;
  timeoutMs: number;
  outDir: string;
}

export interface TraceResult {
  flows: TracedFlow[];
  findings: Finding[];
}

export interface FlowTracer {
  trace(
    flows: readonly Flow[],
    pages: readonly PageSnapshot[],
    options: TraceOptions,
  ): Promise<TraceResult>;
}

const STEP_TIMEOUT = 3000;
/** Product → cart → checkout form: a few hops at most, never the payment. */
const MAX_JOURNEY_HOPS = 3;
const PAYMENT =
  /(payer|paiement|pay now|pay |place order|confirmer (la |ma )?commande|complete (the )?(order|purchase)|acheter maintenant)/i;
const JOURNEY_FORMS = new Set(["contact", "quote", "booking", "login", "signup", "checkout"]);
const ZERO = { structural: 0, visual: 0, overall: 0 };

/** Requests the network guard aborted, per flow context. A step that triggered one did not happen. */
const guardStops = new WeakMap<BrowserContext, BlockedRequest[]>();

function guardStopCount(page: Page): number {
  return guardStops.get(page.context())?.length ?? 0;
}

/**
 * Marks the step as not performed when the guard stopped one of its requests. With
 * navigationOnly, background calls (analytics, beacons) don't count: only a blocked page load does.
 */
function stoppedByGuard(
  page: Page,
  step: Step,
  stopsBefore: number,
  navigationOnly = false,
): boolean {
  const stopped = (guardStops.get(page.context()) ?? [])
    .slice(stopsBefore)
    .some((r) => !navigationOnly || r.resourceType === "document");
  if (!stopped) return false;
  step.performed = false;
  step.note = "not performed: request blocked by the safety guard (safe mode)";
  return true;
}

function stepFinding(
  flow: Flow,
  step: Step,
  draft: Omit<FindingDraft, "target" | "rect">,
): Finding {
  return {
    ...draft,
    id: "",
    url: step.url || flow.startUrl,
    pages: [step.url || flow.startUrl],
    target: step.target,
    rect: null,
  };
}

const isPaymentField = (field: FieldInfo) => isPaymentToken(autofillToken(field.autocomplete));

/** Replays each flow in a fresh context. Never performs irreversible steps by default. */
export class PlaywrightTracer implements FlowTracer {
  constructor(
    private readonly browser: BrowserProvider,
    private readonly logger: Logger,
  ) {}

  async trace(
    flows: readonly Flow[],
    pages: readonly PageSnapshot[],
    options: TraceOptions,
  ): Promise<TraceResult> {
    const findings: Finding[] = [];
    const traced = await mapPool(flows, options.concurrency, async (flow) => {
      const result = await this.traceOne(flow, pages, options);
      findings.push(...result.findings);
      this.logger.info(`  traced ${flow.id} (${result.flow.status})`);
      return result.flow;
    });
    return { flows: traced, findings };
  }

  private async traceOne(flow: Flow, pages: readonly PageSnapshot[], options: TraceOptions) {
    const stops: BlockedRequest[] = [];
    const context = await this.browser.newContext({
      blockMedia: true,
      blockMutations: !options.allowSubmit,
      onBlocked: (blocked) => stops.push(blocked),
    });
    guardStops.set(context, stops);
    const page = await context.newPage();
    const steps: Step[] = [];
    const findings: Finding[] = [];
    const out: TracedFlow = {
      ...flow,
      status: "traced",
      steps,
      screenshot: null,
      error: "",
      score: ZERO,
    };
    try {
      if (!(await this.reachStart(page, flow, steps, findings, options)))
        return { flow: out, findings };
      if (flow.formIndex >= 0) {
        const form = pages.find((p) => p.url === flow.startUrl)?.forms[flow.formIndex];
        if (!form) throw new Error("form not found in crawl snapshot");
        await page
          .locator("form")
          .nth(form.index)
          .waitFor({ state: "visible", timeout: STEP_TIMEOUT })
          .catch(() => {});
        await this.traceForm(page, flow, form, steps, findings, options);
      } else if (flow.cta) {
        const clicked = await this.traceCta(page, flow, steps, findings, options);
        if (clicked) await this.continueJourney(page, flow, steps, findings, options);
      }
      out.screenshot = await takeScreenshot(
        page,
        join(options.outDir, "screens"),
        `flow-${flow.id}`,
        800,
      ).catch(() => null);
    } catch (error) {
      out.status = "failed";
      out.error = (error as Error).message.split("\n")[0] ?? "unknown error";
    } finally {
      await context.close().catch(() => {});
    }
    if (steps.some((s) => s.note.startsWith("unreachable"))) out.status = "failed";
    return { flow: out, findings };
  }

  /**
   * Arrives the way a visitor does: clicking from the home page along the flow's route.
   * Returns false when the guard stopped a click on the way, so the flow must not go on.
   */
  private async reachStart(
    page: Page,
    flow: Flow,
    steps: Step[],
    findings: Finding[],
    options: TraceOptions,
  ): Promise<boolean> {
    const from = flow.route[0]?.url ?? flow.startUrl;
    await navigate(page, from, options.timeoutMs);
    steps.push(gotoStep(from));
    await dismissConsent(page);
    const origin = new URL(from).origin;

    for (const [index, hop] of flow.route.entries()) {
      const expected = flow.route[index + 1]?.url ?? flow.startUrl;
      const step: Step = {
        action: "click",
        url: hop.url,
        target: hop.target,
        value: "",
        performed: false,
        locator: "none",
        note: "",
      };
      steps.push(step);
      const found = await locate(page, hop.target);
      if (found) {
        step.locator = found.strategy;
        const stopsBefore = guardStopCount(page);
        await Promise.all([
          page
            .waitForURL((url) => url.toString() !== hop.url, { timeout: options.timeoutMs })
            .catch(() => {}),
          found.locator.click({ timeout: STEP_TIMEOUT }).catch(() => {}),
        ]);
        if (stoppedByGuard(page, step, stopsBefore, true)) return false;
      }
      if (found && normalizeUrl(page.url(), hop.url, origin) === expected) {
        step.performed = true;
        step.note = `landed on ${page.url()}`;
        await settle(page);
        await dismissConsent(page);
        continue;
      }
      step.note = "link did not lead to the next page; went to the flow page directly";
      findings.push(
        stepFinding(flow, step, {
          rule: "unusable-entry-link",
          lens: "structural",
          severity: "major",
          title: "A link on the way to this flow could not be followed",
          fix: "Use a plain <a href> to the page, visible and not covered, so an agent can click its way in.",
        }),
      );
      await navigate(page, flow.startUrl, options.timeoutMs);
      steps.push(gotoStep(flow.startUrl));
      await dismissConsent(page);
      return true;
    }
    return true;
  }

  /**
   * After a call to action, keeps going like a visitor: fills the form it leads to, or for a
   * purchase walks cart → checkout. Stops before anything irreversible.
   */
  private async continueJourney(
    page: Page,
    flow: Flow,
    steps: Step[],
    findings: Finding[],
    options: TraceOptions,
  ): Promise<void> {
    const clicked = new Set(flow.cta ? [flow.cta.css, flow.cta.name] : []);
    for (let hop = 0; hop < MAX_JOURNEY_HOPS; hop++) {
      await page.waitForLoadState("domcontentloaded").catch(() => {});
      const snapshot = await page.evaluate(extractPage);
      const form = snapshot.forms.find((f) => {
        const kind = classifyForm(f, { url: page.url(), title: snapshot.title });
        return kind !== null && JOURNEY_FORMS.has(kind);
      });
      if (form) {
        await this.traceForm(page, flow, form, steps, findings, options);
        return;
      }
      // only a real cart journey (it began with "add to cart") must lead to a checkout page
      if (flow.kind !== "checkout" || !ADD_TO_CART.test(flow.cta?.name || flow.cta?.text || ""))
        return;
      const next = nextCheckoutControl(
        snapshot.elements.filter((el) => !clicked.has(el.css) && !clicked.has(el.name)),
      );
      if (!next) {
        steps.push({
          action: "click",
          url: page.url(),
          target: null,
          value: "",
          performed: false,
          locator: "none",
          note: "unreachable: no cart or checkout link found after adding to cart",
        });
        findings.push(
          stepFinding(flow, steps.at(-1) as Step, {
            rule: "no-path-to-checkout",
            lens: "structural",
            severity: "critical",
            title: "After adding to cart, no visible link or button leads to the checkout",
            fix: 'Show a clear "View cart" or "Checkout" link once a product is added, as a real link or button.',
          }),
        );
        return;
      }
      clicked.add(next.css);
      if (next.name) clicked.add(next.name);
      if (!(await this.clickTarget(page, flow, next, steps, findings, options))) return;
    }
  }

  private async clickTarget(
    page: Page,
    flow: Flow,
    target: ElementInfo,
    steps: Step[],
    findings: Finding[],
    options: TraceOptions,
  ): Promise<boolean> {
    const step: Step = {
      action: "click",
      url: page.url(),
      target: { role: target.role, name: target.name, text: target.text, css: target.css },
      value: "",
      performed: false,
      locator: "none",
      note: "",
    };
    steps.push(step);
    const found = await locate(page, step.target as NonNullable<Step["target"]>);
    if (!found) {
      step.note = "unreachable: element not found";
      return false;
    }
    step.locator = found.strategy;
    try {
      const stopsBefore = guardStopCount(page);
      await Promise.all([
        page.waitForLoadState("domcontentloaded", { timeout: options.timeoutMs }).catch(() => {}),
        found.locator.click({ timeout: STEP_TIMEOUT }),
      ]);
      await page.waitForTimeout(300);
      if (stoppedByGuard(page, step, stopsBefore)) return false;
      step.performed = true;
      step.note = `landed on ${page.url()}`;
      return true;
    } catch (error) {
      step.note = `unreachable: ${(error as Error).message.split("\n")[0]}`;
      findings.push(
        stepFinding(flow, step, {
          rule: "blocked-interaction",
          lens: "visual",
          severity: "critical",
          title: "A step of the purchase could not be clicked (hidden, covered or disabled)",
          fix: "Make sure the cart and checkout controls are visible, enabled and not covered.",
        }),
      );
      return false;
    }
  }

  private async traceForm(
    page: Page,
    flow: Flow,
    form: PageSnapshot["forms"][number],
    steps: Step[],
    findings: Finding[],
    options: TraceOptions,
  ): Promise<void> {
    const scope = page.locator("form").nth(form.index);
    const hasPaymentField = form.fields.some(isPaymentField);
    for (const field of form.fields) {
      const isChoice = field.type === "checkbox" || field.type === "radio";
      if (isChoice && !field.required) continue;
      const action = field.tag === "select" ? "select" : isChoice ? "check" : "fill";
      const value =
        action === "select"
          ? (field.options.find(Boolean) ?? "")
          : action === "check"
            ? ""
            : fakeValue(field);
      const step: Step = {
        action,
        url: page.url(),
        target: field,
        value,
        performed: false,
        locator: "none",
        note: "",
      };
      steps.push(step);
      if (isPaymentField(field)) {
        step.note = "not performed: payment field (never filled)";
        continue;
      }
      const found = await locate(scope, field, page);
      if (!found) {
        step.note = "unreachable: no locator matched";
        findings.push(
          stepFinding(flow, step, {
            rule: "unreachable-field",
            lens: "structural",
            severity: "critical",
            title: "A form field could not be found by role, label, text or CSS",
            fix: "Give the field a stable, labeled presence in the DOM: a <label for> and a unique name.",
          }),
        );
        continue;
      }
      step.locator = found.strategy;
      if (found.strategy === "css" || found.strategy === "text") {
        findings.push(
          stepFinding(flow, step, {
            rule: "no-semantic-locator",
            lens: "structural",
            severity: "major",
            title: "An agent can only find this field by its position in the page",
            fix: "Add a visible <label for> (or aria-label) so the field has an accessible name.",
          }),
        );
      }
      try {
        if (action === "fill") await found.locator.fill(value, { timeout: STEP_TIMEOUT });
        else if (action === "select")
          await found.locator.selectOption(value, { timeout: STEP_TIMEOUT });
        else await found.locator.check({ timeout: STEP_TIMEOUT });
        step.performed = true;
      } catch (error) {
        step.note = `unreachable: ${(error as Error).message.split("\n")[0]}`;
        findings.push(
          stepFinding(flow, step, {
            rule: "blocked-interaction",
            lens: "visual",
            severity: "critical",
            title: "The field exists but could not be filled (hidden, covered or disabled)",
            fix: "Make sure the field is visible, enabled and not covered by another element.",
          }),
        );
      }
    }

    if (!form.submit) return;
    const submit: Step = {
      action: "submit",
      url: page.url(),
      target: form.submit,
      value: "",
      performed: false,
      locator: "none",
      note: "",
    };
    steps.push(submit);
    const found = await locate(scope, form.submit, page);
    if (!found) {
      submit.note = "unreachable: submit button not found";
      return;
    }
    submit.locator = found.strategy;
    // a checkout form submits a payment or an order: never, even with --allow-submit
    if (flow.kind === "checkout") {
      submit.note = "not performed: payment and orders are never submitted";
      return;
    }
    const safe = flow.kind === "search" && !hasPaymentField;
    if (!safe && !options.allowSubmit) {
      submit.note = "not performed: irreversible step (safe mode)";
      return;
    }
    const stopsBefore = guardStopCount(page);
    await Promise.all([
      page.waitForLoadState("domcontentloaded", { timeout: options.timeoutMs }).catch(() => {}),
      found.locator.click({ timeout: STEP_TIMEOUT }),
    ]);
    if (stoppedByGuard(page, submit, stopsBefore)) return;
    submit.performed = true;
    submit.note = `landed on ${page.url()}`;
  }

  private async traceCta(
    page: Page,
    flow: Flow,
    steps: Step[],
    findings: Finding[],
    options: TraceOptions,
  ): Promise<boolean> {
    const cta = flow.cta;
    if (!cta) return false;
    const step: Step = {
      action: "click",
      url: page.url(),
      target: cta,
      value: "",
      performed: false,
      locator: "none",
      note: "",
    };
    steps.push(step);
    const found = await locate(page, cta);
    if (!found) {
      step.note = "unreachable: call to action not found";
      return false;
    }
    step.locator = found.strategy;
    if (found.strategy === "css") {
      findings.push(
        stepFinding(flow, step, {
          rule: "no-semantic-locator",
          lens: "structural",
          severity: "major",
          title: "This call to action has no role or name an agent can target",
          fix: "Use a real <a href> or <button> with a clear text label.",
        }),
      );
    }
    const isLink = cta.role === "link";
    if (!isLink && IRREVERSIBLE.test(cta.name || cta.text) && !options.allowSubmit) {
      step.note = "not performed: irreversible step (safe mode)";
      return false;
    }
    try {
      const stopsBefore = guardStopCount(page);
      await Promise.all([
        page.waitForLoadState("domcontentloaded", { timeout: options.timeoutMs }).catch(() => {}),
        found.locator.click({ timeout: STEP_TIMEOUT }),
      ]);
      await page.waitForTimeout(300);
      if (stoppedByGuard(page, step, stopsBefore)) return false;
      step.performed = true;
      step.note = `landed on ${page.url()}`;
      return true;
    } catch (error) {
      step.note = `unreachable: ${(error as Error).message.split("\n")[0]}`;
      findings.push(
        stepFinding(flow, step, {
          rule: "blocked-interaction",
          lens: "visual",
          severity: "critical",
          title: "The call to action could not be clicked (hidden, covered or disabled)",
          fix: "Make sure the element is visible, enabled and not covered by an overlay.",
        }),
      );
      return false;
    }
  }
}

function gotoStep(url: string): Step {
  return {
    action: "goto",
    url,
    target: null,
    value: "",
    performed: true,
    locator: "none",
    note: "",
  };
}

/** Prefers "checkout" over "view cart"; never a payment or order confirmation button. */
function nextCheckoutControl(elements: readonly ElementInfo[]): ElementInfo | null {
  const usable = elements.filter(
    (el) =>
      el.visible &&
      ["link", "button"].includes(el.role) &&
      !PAYMENT.test(el.name || el.text) &&
      !ADD_TO_CART.test(el.name || el.text) &&
      (el.role === "link" ||
        !IRREVERSIBLE.test(el.name || el.text) ||
        GO_TO_CHECKOUT.test(el.name || el.text)),
  );
  return (
    usable.find((el) => GO_TO_CHECKOUT.test(el.name || el.text)) ??
    usable.find((el) => VIEW_CART.test(el.name || el.text)) ??
    null
  );
}
