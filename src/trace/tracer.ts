import { join } from "node:path";
import type { Page } from "playwright";
import type { BrowserProvider } from "../browser/browser";
import type { Logger } from "../core/logger";
import { mapPool } from "../core/pool";
import type { Finding, FindingDraft, Flow, PageSnapshot, Step, TracedFlow } from "../core/types";
import { dismissConsent, navigate, takeScreenshot } from "../crawl/page-reader";
import { IRREVERSIBLE } from "../discover/vocabulary";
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
const ZERO = { structural: 0, visual: 0, overall: 0 };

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
    const context = await this.browser.newContext({ blockMedia: true });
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
      await navigate(page, flow.startUrl, options.timeoutMs);
      steps.push({
        action: "goto",
        url: flow.startUrl,
        target: null,
        value: "",
        performed: true,
        locator: "none",
        note: "",
      });
      await dismissConsent(page);
      if (flow.formIndex >= 0) {
        const form = pages.find((p) => p.url === flow.startUrl)?.forms[flow.formIndex];
        if (!form) throw new Error("form not found in crawl snapshot");
        await this.traceForm(page, flow, form, steps, findings, options);
      } else if (flow.cta) {
        await this.traceCta(page, flow, steps, findings, options);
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

  private async traceForm(
    page: Page,
    flow: Flow,
    form: PageSnapshot["forms"][number],
    steps: Step[],
    findings: Finding[],
    options: TraceOptions,
  ): Promise<void> {
    const scope = page.locator("form").nth(form.index);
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
    const safe = flow.kind === "search";
    if (!safe && !options.allowSubmit) {
      submit.note = "not performed: irreversible step (safe mode)";
      return;
    }
    await Promise.all([
      page.waitForLoadState("domcontentloaded", { timeout: options.timeoutMs }).catch(() => {}),
      found.locator.click({ timeout: STEP_TIMEOUT }),
    ]);
    submit.performed = true;
    submit.note = `landed on ${page.url()}`;
  }

  private async traceCta(
    page: Page,
    flow: Flow,
    steps: Step[],
    findings: Finding[],
    options: TraceOptions,
  ): Promise<void> {
    const cta = flow.cta;
    if (!cta) return;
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
      return;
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
      return;
    }
    try {
      await Promise.all([
        page.waitForLoadState("domcontentloaded", { timeout: options.timeoutMs }).catch(() => {}),
        found.locator.click({ timeout: STEP_TIMEOUT }),
      ]);
      step.performed = true;
      step.note = `landed on ${page.url()}`;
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
    }
  }
}
