import { expect, test } from "bun:test";
import { parseRobots } from "../../src/core/robots";

const U = (p: string) => `https://example.com${p}`;

test("longest match wins and allow wins ties", () => {
  const r = parseRobots("User-agent: *\nDisallow: /private/\nAllow: /private/ok\n");
  expect(r.isAllowed(U("/private/x"))).toBe(false);
  expect(r.isAllowed(U("/private/ok/page"))).toBe(true);
  expect(r.isAllowed(U("/public"))).toBe(true);
});

test("a group for sitetrail overrides the wildcard group", () => {
  const r = parseRobots("User-agent: *\nDisallow: /\n\nUser-agent: Sitetrail\nDisallow: /admin\n");
  expect(r.isAllowed(U("/"))).toBe(true);
  expect(r.isAllowed(U("/admin/x"))).toBe(false);
});

test("supports * and $ patterns and crawl-delay", () => {
  const r = parseRobots("User-agent: *\nDisallow: /*.php$\nCrawl-delay: 2\n");
  expect(r.isAllowed(U("/index.php"))).toBe(false);
  expect(r.isAllowed(U("/index.php?x=1"))).toBe(true);
  expect(r.crawlDelayMs).toBe(2000);
});

test("empty or comment-only files allow everything", () => {
  expect(parseRobots("# nothing\n").isAllowed(U("/x"))).toBe(true);
});
