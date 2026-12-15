/** robots.txt per RFC 9309. See docs/adr/0005-safe-by-default.md. */
export interface RobotsPolicy {
  isAllowed(url: string): boolean;
  crawlDelayMs: number;
}

interface Rule {
  allow: boolean;
  pattern: string;
  regex: RegExp;
}

interface Group {
  agents: string[];
  rules: Rule[];
  crawlDelayMs: number;
}

const ALLOW_ALL: RobotsPolicy = { isAllowed: () => true, crawlDelayMs: 0 };
const DISALLOW_ALL: RobotsPolicy = { isAllowed: () => false, crawlDelayMs: 0 };

function toRegex(pattern: string): RegExp {
  const anchored = pattern.endsWith("$");
  const body = (anchored ? pattern.slice(0, -1) : pattern)
    .split("*")
    .map((part) => part.replace(/[.+?^${}()|[\]\\]/g, "\\$&"))
    .join(".*");
  return new RegExp(`^${body}${anchored ? "$" : ""}`);
}

function parseGroups(text: string): Group[] {
  const groups: Group[] = [];
  let current: Group | null = null;
  let lastWasAgent = false;
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.replace(/#.*/, "").trim();
    const sep = line.indexOf(":");
    if (sep < 0) continue;
    const key = line.slice(0, sep).trim().toLowerCase();
    const value = line.slice(sep + 1).trim();
    if (key === "user-agent") {
      if (!current || !lastWasAgent) {
        current = { agents: [], rules: [], crawlDelayMs: 0 };
        groups.push(current);
      }
      current.agents.push(value.toLowerCase());
      lastWasAgent = true;
      continue;
    }
    lastWasAgent = false;
    if (!current) continue;
    if ((key === "allow" || key === "disallow") && value) {
      current.rules.push({ allow: key === "allow", pattern: value, regex: toRegex(value) });
    } else if (key === "crawl-delay") {
      const seconds = Number.parseFloat(value);
      if (Number.isFinite(seconds)) current.crawlDelayMs = Math.min(seconds, 10) * 1000;
    }
  }
  return groups;
}

export function parseRobots(text: string, userAgent = "sitetrail"): RobotsPolicy {
  const groups = parseGroups(text);
  const ua = userAgent.toLowerCase();
  const own = groups.filter((g) => g.agents.some((a) => a !== "*" && ua.includes(a)));
  const chosen = own.length > 0 ? own : groups.filter((g) => g.agents.includes("*"));
  const rules = chosen.flatMap((g) => g.rules);
  const crawlDelayMs = Math.max(0, ...chosen.map((g) => g.crawlDelayMs));
  if (rules.length === 0) return { ...ALLOW_ALL, crawlDelayMs };
  return {
    crawlDelayMs,
    isAllowed(url: string): boolean {
      const { pathname, search } = new URL(url);
      const path = pathname + search;
      let best: Rule | null = null;
      for (const rule of rules) {
        if (!rule.regex.test(path)) continue;
        const longer = !best || rule.pattern.length > best.pattern.length;
        const tieAllow = best && rule.pattern.length === best.pattern.length && rule.allow;
        if (longer || tieAllow) best = rule;
      }
      return best?.allow ?? true;
    },
  };
}

export async function fetchRobots(origin: string, userAgent: string, timeoutMs: number) {
  try {
    const res = await fetch(`${origin}/robots.txt`, {
      headers: { "user-agent": userAgent },
      signal: AbortSignal.timeout(timeoutMs),
      redirect: "follow",
    });
    if (res.status >= 500)
      return { policy: DISALLOW_ALL, note: `robots.txt returned ${res.status}` };
    if (res.status >= 400) return { policy: ALLOW_ALL, note: "" };
    return { policy: parseRobots(await res.text()), note: "" };
  } catch (error) {
    return { policy: DISALLOW_ALL, note: `robots.txt unreachable: ${(error as Error).message}` };
  }
}
