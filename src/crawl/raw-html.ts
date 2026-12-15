const ANCHOR_HREF = /<a\b[^>]*?\shref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi;

/** href values of <a> tags in server HTML, without running scripts. */
export function hrefsInHtml(html: string): string[] {
  return [...html.matchAll(ANCHOR_HREF)].map((m) =>
    (m[1] ?? m[2] ?? m[3] ?? "").replace(/&amp;/g, "&"),
  );
}
