import type { FindingDraft, Lens, PageSnapshot } from "../core/types";

/** A detector is a pure function of one page snapshot. See docs/adr/0006-two-lens-scoring.md. */
export interface Detector {
  readonly rule: string;
  readonly lens: Lens;
  detect(page: PageSnapshot): FindingDraft[];
}
