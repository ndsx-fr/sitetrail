/** The trail.json contract. See docs/adr/0002-trail-json-single-contract.md. */
export const TRAIL_VERSION = "0.1";

export type Lens = "structural" | "visual";
export type Severity = "critical" | "major" | "minor";

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** How an agent can find an element: role and accessible name first, CSS last. */
export interface Target {
  role: string;
  name: string;
  text: string;
  css: string;
}

export type NameSource = "aria" | "label" | "content" | "alt" | "title" | "placeholder" | "none";

export interface ElementInfo extends Target {
  tag: string;
  type: string;
  href: string;
  nameSource: NameSource;
  visible: boolean;
  inViewport: boolean;
  occluded: boolean;
  nonSemanticClickable: boolean;
  rect: Rect;
  formIndex: number;
}

export interface FieldInfo extends Target {
  tag: string;
  type: string;
  fieldName: string;
  required: boolean;
  options: string[];
}

export interface FormInfo {
  index: number;
  css: string;
  action: string;
  method: string;
  fields: FieldInfo[];
  submit: Target | null;
  text: string;
}

export interface ConsentInfo {
  found: boolean;
  dismissed: boolean;
  text: string;
}

/** Everything extracted from one page in one pass. Detectors read only this. */
export interface PageSnapshot {
  url: string;
  title: string;
  lang: string;
  elements: ElementInfo[];
  forms: FormInfo[];
  links: string[];
  captcha: boolean;
  hoverOnlyMenus: string[];
  consent: ConsentInfo;
  docWidth: number;
  screenshot: Screenshot | null;
  /** False when read by an engine without rendering: visual detectors skip the page. */
  layout: boolean;
}

export interface Screenshot {
  path: string;
  width: number;
  height: number;
}

export interface PageSummary {
  url: string;
  title: string;
  lang: string;
  screenshot: Screenshot | null;
}

export type FlowKind =
  "contact" | "quote" | "booking" | "newsletter" | "search" | "login" | "signup" | "checkout";

export interface Flow {
  id: string;
  kind: FlowKind;
  goal: string;
  startUrl: string;
  /** Index of the form on startUrl, or -1 for call-to-action flows. */
  formIndex: number;
  cta: Target | null;
}

export type StepAction = "goto" | "fill" | "select" | "check" | "click" | "submit";
export type LocatorStrategy = "role" | "label" | "text" | "css" | "none";

export interface Step {
  action: StepAction;
  url: string;
  target: Target | null;
  value: string;
  performed: boolean;
  locator: LocatorStrategy;
  note: string;
}

export type FlowStatus = "traced" | "failed";

export interface TracedFlow extends Flow {
  status: FlowStatus;
  steps: Step[];
  screenshot: Screenshot | null;
  error: string;
  score: Scores;
}

export interface FindingDraft {
  rule: string;
  lens: Lens;
  severity: Severity;
  title: string;
  fix: string;
  target: Target | null;
  rect: Rect | null;
}

export interface Finding extends FindingDraft {
  id: string;
  url: string;
  pages: string[];
}

export interface Scores {
  structural: number;
  visual: number;
  overall: number;
}

export type EngineName = "auto" | "chromium" | "lightpanda";

export interface RunOptions {
  url: string;
  engine: EngineName;
  maxPages: number;
  maxDepth: number;
  concurrency: number;
  timeoutMs: number;
  allowSubmit: boolean;
  headed: boolean;
}

export interface Trail {
  $schema: string;
  version: string;
  generatedAt: string;
  tool: { name: string; version: string };
  site: { origin: string; name: string };
  options: Omit<RunOptions, "headed">;
  stats: { pages: number; durationMs: number; engine: string };
  score: Scores;
  pages: PageSummary[];
  flows: TracedFlow[];
  findings: Finding[];
}
