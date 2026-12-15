import type { FindingDraft, PageSnapshot } from "../core/types";

/** A detector is a pure function of one page snapshot. See docs/adr/0006-two-lens-scoring.md. */
export interface Detector {
  readonly rule: string;
  detect(page: PageSnapshot): FindingDraft[];
}
