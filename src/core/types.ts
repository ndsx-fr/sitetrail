/** The trail.json contract. See docs/adr/0002-trail-json-single-contract.md. */
export const TRAIL_VERSION = "0.2";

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
  /**
   * Role in a shop, from the platform's own markup (ids, classes, data attributes, form names);
   * empty when unknown.
   */
  commerce: "" | "add-to-cart" | "cart" | "checkout";
}

export interface FieldInfo extends Target {
  tag: string;
  type: string;
  fieldName: string;
  /** Lowercased, trimmed HTML autocomplete attribute; "" when absent. */
  autocomplete: string;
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
  /**
   * name attributes of hidden inputs and submit buttons. Platforms mark their forms there
   * (Shopify: id + add, WooCommerce: add-to-cart), whatever the visible language.
   */
  controlNames: string[];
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
  /** <link rel="canonical">, absolute, or "". */
  canonical: string;
  /** From <meta name="robots"> and the X-Robots-Tag header. */
  robots: RobotsDirectives;
  /** schema.org Product found in JSON-LD or microdata. */
  productData: boolean;
  /** Same-origin links present after rendering but absent from the HTML the server sent. */
  jsOnlyLinks: string[];
  /** Internal links on this page that answered 4xx or 5xx. */
  brokenLinks: BrokenLink[];
  graph: LinkGraphInfo;
}

export interface RobotsDirectives {
  noindex: boolean;
  nofollow: boolean;
}

export interface BrokenLink {
  url: string;
  status: number;
}

/** Where the page sits in the site's link graph, the way a search engine sees it. */
export interface LinkGraphInfo {
  /** Clicks from the home page, or -1 when no crawled page links to it. */
  depth: number;
  /** Crawled pages that link to it. */
  inbound: number;
  inSitemap: boolean;
  /** False when the crawl hit --max-pages: orphan checks are then unreliable. */
  complete: boolean;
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
  depth: number;
  inbound: number;
  inSitemap: boolean;
  noindex: boolean;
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
  /**
   * The call to action puts a product in the cart, decided at discovery from the page's
   * structure or wording: the tracer may let its request through, then heads for the checkout.
   */
  addsToCart?: boolean;
  /** The links a visitor clicks from the home page to reach startUrl, in order. Empty from home. */
  route: FlowEntry[];
}

export interface FlowEntry {
  url: string;
  target: Target;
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
