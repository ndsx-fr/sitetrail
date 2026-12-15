const SKIPPED_EXTENSIONS =
  /\.(pdf|zip|rar|7z|gz|tar|dmg|exe|msi|jpe?g|png|gif|webp|avif|svg|ico|mp[34]|mov|avi|webm|wav|ogg|woff2?|ttf|eot|css|js|json|xml|rss|txt|docx?|xlsx?|pptx?)$/i;
const TRACKING_PARAM = /^(utm_\w+|gclid|fbclid|mc_cid|mc_eid|ref)$/i;
const IGNORED_PATH = /^\/cdn-cgi\//;
const UNSAFE_PATH = /(logout|log-out|signout|sign-out|deconnexion|delete|supprimer|unsubscribe)/i;

/** Returns a canonical same-origin URL worth crawling, or null. */
export function normalizeUrl(raw: string, base: string, origin: string): string | null {
  let url: URL;
  try {
    url = new URL(raw, base);
  } catch {
    return null;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  if (url.origin !== origin) return null;
  if (SKIPPED_EXTENSIONS.test(url.pathname) || UNSAFE_PATH.test(url.pathname)) return null;
  if (IGNORED_PATH.test(url.pathname)) return null;
  url.hash = "";
  for (const key of [...url.searchParams.keys()]) {
    if (TRACKING_PARAM.test(key)) url.searchParams.delete(key);
  }
  url.searchParams.sort();
  return url.toString();
}

const PRIORITY =
  /(contact|devis|quote|estimate|book|reserv|rendez-vous|appointment|rdv|cart|panier|checkout|commande|order|login|connexion|signin|sign-in|signup|register|inscription|compte|account|shop|boutique|produit|product|tarif|pricing)/i;

/** Lower is visited first: business-flow URLs, then shallow paths. */
export function urlPriority(url: string, depth: number): number {
  const path = new URL(url).pathname;
  return (PRIORITY.test(path) ? 0 : 10) + depth * 2 + path.split("/").length * 0.1;
}

export function slugify(value: string): string {
  return (
    value
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "site"
  );
}
