import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import type { Page } from "playwright";
import { VIEWPORT } from "../browser/browser";
import type { ConsentInfo, PageSnapshot, Screenshot } from "../core/types";
import { extractPage, markConsentButton } from "./extract";

const MAX_SCREENSHOT_HEIGHT = 4000;

export async function navigate(page: Page, url: string, timeoutMs: number): Promise<number> {
  const response = await page.goto(url, { waitUntil: "domcontentloaded", timeout: timeoutMs });
  await page.waitForLoadState("load", { timeout: Math.min(3000, timeoutMs) }).catch(() => {});
  return response?.status() ?? 0;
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
  };
}
