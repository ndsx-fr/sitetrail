import { keyPageUrls } from "../core/key-pages";
import type { Finding, Lens, PageSnapshot, Scores, Severity, TracedFlow } from "../core/types";
import type { Detector } from "./detector";

export const SEVERITY_WEIGHT: Record<Severity, number> = { critical: 15, major: 7, minor: 3 };
const SEVERITY_ORDER: Record<Severity, number> = { critical: 0, major: 1, minor: 2 };
const PAGE_LEVEL = new Set([
  "captcha",
  "consent-wall",
  "hover-only-menu",
  "missing-lang",
  "js-only-links",
  "orphan-page",
  "deep-page",
  "missing-product-data",
]);

export interface ScoreResult {
  findings: Finding[];
  flows: TracedFlow[];
  score: Scores;
}

export interface Scorer {
  score(
    pages: readonly PageSnapshot[],
    flows: readonly TracedFlow[],
    stepFindings: readonly Finding[],
  ): ScoreResult;
}

/** Costs weight for the first occurrence of a rule, half as much for each repeat, capped at 2x. */
export function scoreFindings(
  findings: readonly Pick<Finding, "rule" | "lens" | "severity" | "pages">[],
): Scores {
  const penalty: Record<Lens, number> = { structural: 0, visual: 0 };
  const byRule = new Map<string, { lens: Lens; weight: number; count: number }>();
  for (const f of findings) {
    const entry = byRule.get(f.rule) ?? {
      lens: f.lens,
      weight: SEVERITY_WEIGHT[f.severity],
      count: 0,
    };
    entry.weight = Math.max(entry.weight, SEVERITY_WEIGHT[f.severity]);
    entry.count += 1;
    byRule.set(f.rule, entry);
  }
  for (const { lens, weight, count } of byRule.values()) {
    penalty[lens] += weight * 2 * (1 - 0.5 ** count);
  }
  const structural = Math.max(0, Math.round(100 - penalty.structural));
  const visual = Math.max(0, Math.round(100 - penalty.visual));
  return { structural, visual, overall: Math.round((structural + visual) / 2) };
}

/** Merges findings repeated across pages (header, footer) into one. */
export function mergeFindings(findings: readonly Finding[]): Finding[] {
  const merged = new Map<string, Finding>();
  for (const f of findings) {
    const key = PAGE_LEVEL.has(f.rule)
      ? f.rule
      : `${f.rule}|${f.target?.css ?? ""}|${f.target?.name ?? ""}`;
    const existing = merged.get(key);
    if (existing) {
      for (const p of f.pages) if (!existing.pages.includes(p)) existing.pages.push(p);
      if (SEVERITY_ORDER[f.severity] < SEVERITY_ORDER[existing.severity])
        existing.severity = f.severity;
    } else {
      merged.set(key, { ...f, pages: [...f.pages] });
    }
  }
  return [...merged.values()]
    .sort(
      (a, b) =>
        SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity] || a.rule.localeCompare(b.rule),
    )
    .map((f, i) => ({ ...f, id: `F${String(i + 1).padStart(3, "0")}` }));
}

export class DetectorScorer implements Scorer {
  constructor(private readonly detectors: readonly Detector[]) {}

  score(
    pages: readonly PageSnapshot[],
    flows: readonly TracedFlow[],
    stepFindings: readonly Finding[],
  ): ScoreResult {
    const raw: Finding[] = [...stepFindings];
    const keyPages = new Set(pages[0] ? keyPageUrls(pages[0].url, flows) : []);
    for (const page of pages) {
      const visual = page.layout && keyPages.has(page.url);
      for (const detector of this.detectors) {
        if (detector.lens === "visual" && !visual) continue;
        for (const draft of detector.detect(page)) {
          raw.push({ ...draft, id: "", url: page.url, pages: [page.url] });
        }
      }
    }
    const findings = mergeFindings(raw);
    const scoredFlows = flows.map((flow) => ({ ...flow, score: scoreFlow(flow, findings) }));
    return { findings, flows: scoredFlows, score: scoreFindings(findings) };
  }
}

/** A flow pays for findings on its own steps and page-level findings of its start page. */
function scoreFlow(flow: TracedFlow, findings: readonly Finding[]): Scores {
  const touched = new Set(flow.steps.flatMap((s) => (s.target ? [s.target.css] : [])));
  const relevant = findings.filter(
    (f) =>
      f.pages.includes(flow.startUrl) &&
      ((f.target && touched.has(f.target.css)) || PAGE_LEVEL.has(f.rule) || f.target === null),
  );
  const scores = scoreFindings(relevant);
  if (flow.status === "failed") {
    return {
      structural: Math.min(scores.structural, 40),
      visual: Math.min(scores.visual, 40),
      overall: Math.min(scores.overall, 40),
    };
  }
  return scores;
}
