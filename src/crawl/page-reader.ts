import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import type { Page } from "playwright";
import { VIEWPORT } from "../browser/browser";
import type { ConsentInfo, PageSnapshot, RobotsDirectives, Screenshot } from "../core/types";
import { extractPage, markConsentButton } from "./extract";

const MAX_SCREENSHOT_HEIGHT = 4000;

export interface Navigation {
  status: number;
  /** The HTML the server sent, before any script ran (what simple fetchers and LLM tools see). */
  html: string;
  robotsHeader: string;
}

export async function navigate(page: Page, url: string, timeoutMs: number): Promise<Navigation> {
  const response = await page.goto(url, { waitUntil: "domcontentloaded", timeout: timeoutMs });
  await page.waitForLoadState("load", { timeout: Math.min(3000, timeoutMs) }).catch(() => {});
  if (!response) return { status: 0, html: "", robotsHeader: "" };
  const isHtml = /html/i.test(response.headers()["content-type"] ?? "");
  return {
    status: response.status(),
    html: isHtml ? await response.text().catch(() => "") : "",
    robotsHeader: response.headers()["x-robots-tag"] ?? "",
  };
}

/** Parses comma-separated robots directives from meta tags and headers. */
export function parseRobotsDirectives(...sources: string[]): RobotsDirectives {
  const tokens = sources.join(",").toLowerCase();
  return {
    noindex: /\b(noindex|none)\b/.test(tokens),
    nofollow: /\b(nofollow|none)\b/.test(tokens),
  };
}

/** Dismisses a consent banner the way a user would. */
export async function dismissConsent(page: Page): Promise<ConsentInfo> {
  const marked = await page.evaluate(markConsentButton).catch(() => ({ found: false, text: "" }));
  if (!marked.found) return { found: false, dismissed: false, text: "" };
  const dismissed = await page
    .locator("[data-sitetrail-consent]")
    .first()
    .click({ timeout: 2000 })
    .then(() => true)
    .catch(() => false);
  if (dismissed) await page.waitForTimeout(150);
  return { found: true, dismissed, text: marked.text };
}

export async function takeScreenshot(
  page: Page,
  dir: string,
  name: string,
  docHeight: number,
): Promise<Screenshot> {
  await mkdir(dir, { recursive: true });
  const height = Math.max(VIEWPORT.height, Math.min(docHeight, MAX_SCREENSHOT_HEIGHT));
  const file = `${name}.jpg`;
  await page.screenshot({
    path: join(dir, file),
    type: "jpeg",
    quality: 55,
    fullPage: true,
    clip: { x: 0, y: 0, width: VIEWPORT.width, height },
  });
  return { path: `screens/${file}`, width: VIEWPORT.width, height };
}

/** Reads a loaded page into a snapshot in a single evaluate call. */
export async function readPage(
  page: Page,
  options: {
    consent: ConsentInfo;
    screenshotDir: string | null;
    screenshotName: string;
    layout: boolean;
    robotsHeader: string;
  },
): Promise<PageSnapshot> {
  const data = await page.evaluate(extractPage);
  const screenshot =
    options.screenshotDir && options.layout
      ? await takeScreenshot(
          page,
          options.screenshotDir,
          options.screenshotName,
          data.docHeight,
        ).catch(() => null)
      : null;
  return {
    url: page.url(),
    title: data.title,
    lang: data.lang,
    elements: data.elements,
    forms: data.forms,
    links: data.links,
    captcha: data.captcha,
    hoverOnlyMenus: data.hoverOnlyMenus,
    consent: options.consent,
    docWidth: data.docWidth,
    screenshot,
    layout: options.layout,
    canonical: data.canonical,
    robots: parseRobotsDirectives(data.robotsMeta, options.robotsHeader),
    productData: data.productData,
    jsOnlyLinks: [],
    brokenLinks: [],
    graph: { depth: -1, inbound: 0, inSitemap: false, complete: true },
  };
}
