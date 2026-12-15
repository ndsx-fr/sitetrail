import type { BrowserContext } from "playwright";

/**
 * Analytics, ads and session-replay hosts. They never change what an agent can do on the
 * page, but they cost load time on every visit, so the crawl and the flows skip them.
 */
export const TRACKER_HOST =
  /(^|\.)(google-analytics\.com|googletagmanager\.com|googleadservices\.com|doubleclick\.net|googlesyndication\.com|facebook\.net|connect\.facebook\.com|hotjar\.com|hotjar\.io|clarity\.ms|segment\.(io|com)|mixpanel\.com|amplitude\.com|fullstory\.com|tiktok\.com|analytics\.tiktok\.com|snap\.licdn\.com|ads\.linkedin\.com|bat\.bing\.com|matomo\.cloud|plausible\.io|crisp\.chat|intercom\.io|intercomcdn\.com|hs-scripts\.com|hs-analytics\.net)$/i;

export function isBlocked(url: string, resourceType: string, blockMedia: boolean): boolean {
  if (blockMedia && resourceType === "media") return true;
  try {
    return TRACKER_HOST.test(new URL(url).hostname);
  } catch {
    return false;
  }
}

export async function applyRequestPolicy(
  context: BrowserContext,
  options: { blockMedia: boolean },
): Promise<void> {
  await context.route("**/*", (route) => {
    const request = route.request();
    return isBlocked(request.url(), request.resourceType(), options.blockMedia)
      ? route.abort()
      : route.continue();
  });
}
