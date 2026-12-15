import type { ElementInfo, Flow, FlowKind, FormInfo, PageSnapshot } from "../core/types";
import { BOOKING_WORDS, CTA_VOCABULARY, GOALS, QUOTE_WORDS, SIGNUP_WORDS } from "./vocabulary";

export interface FlowDiscoverer {
  discover(pages: readonly PageSnapshot[]): Flow[];
}

const SEARCH_NAMES = /^(q|s|search|query|recherche|keywords?)$/i;

export function classifyForm(
  form: FormInfo,
  page: Pick<PageSnapshot, "url" | "title">,
): FlowKind | null {
  const fields = form.fields;
  if (fields.length === 0) return null;
  const types = fields.map((f) => f.type);
  const passwords = types.filter((t) => t === "password").length;
  const hasEmail = fields.some(
    (f) => f.type === "email" || /e-?mail|courriel/i.test(`${f.fieldName} ${f.name}`),
  );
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
    if (hasEmail || fields.some((f) => f.type === "tel")) return "booking";
  }
  if (QUOTE_WORDS.test(context) && (hasEmail || hasTextarea)) return "quote";
  if (hasEmail && hasTextarea) return "contact";
  return null;
}

function ctaKind(el: ElementInfo): FlowKind | null {
  if (!el.visible || el.formIndex >= 0) return null;
  if (!["link", "button", "generic"].includes(el.role)) return null;
  const label = el.name || el.text;
  if (!label || label.length > 60) return null;
  return CTA_VOCABULARY.find((v) => v.pattern.test(label))?.kind ?? null;
}

function formSignature(form: FormInfo): string {
  return form.fields.map((f) => `${f.tag}:${f.type}:${f.fieldName}`).join("|");
}

/** Deterministic, offline discovery. See docs/adr/0007-heuristic-discovery-first.md. */
export class HeuristicDiscoverer implements FlowDiscoverer {
  discover(pages: readonly PageSnapshot[]): Flow[] {
    const flows: Flow[] = [];
    const seenForms = new Set<string>();
    const formKinds = new Set<FlowKind>();

    for (const page of pages) {
      for (const form of page.forms) {
        const kind = classifyForm(form, page);
        if (!kind) continue;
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
        });
      }
    }

    const ctaKinds = new Set<FlowKind>();
    for (const page of pages) {
      for (const el of page.elements) {
        const kind = ctaKind(el);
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
          cta: { role: el.role, name: el.name, text: el.text, css: el.css },
        });
      }
    }

    const counts = new Map<FlowKind, number>();
    return flows.map((flow) => {
      const n = (counts.get(flow.kind) ?? 0) + 1;
      counts.set(flow.kind, n);
      return { ...flow, id: n === 1 ? flow.kind : `${flow.kind}-${n}` };
    });
  }
}
