import { describe, expect, test } from "bun:test";
import { normalizeUrl, slugify, urlPriority } from "../../src/core/url";

const O = "https://example.com";

describe("normalizeUrl", () => {
  test("resolves relative links and strips hash and tracking params", () => {
    expect(normalizeUrl("/a?utm_source=x&b=2#top", `${O}/`, O)).toBe(`${O}/a?b=2`);
  });
  test("rejects other origins, files, mailto and unsafe paths", () => {
    expect(normalizeUrl("https://other.com/", `${O}/`, O)).toBeNull();
    expect(normalizeUrl("/brochure.pdf", `${O}/`, O)).toBeNull();
    expect(normalizeUrl("mailto:a@b.c", `${O}/`, O)).toBeNull();
    expect(normalizeUrl("/logout", `${O}/`, O)).toBeNull();
    expect(normalizeUrl("/cdn-cgi/l/email-protection", `${O}/`, O)).toBeNull();
  });
  test("sorts query params so duplicates collapse", () => {
    expect(normalizeUrl("/p?b=1&a=2", `${O}/`, O)).toBe(normalizeUrl("/p?a=2&b=1", `${O}/`, O));
  });
});

test("urlPriority visits business pages first", () => {
  expect(urlPriority(`${O}/contact`, 2)).toBeLessThan(urlPriority(`${O}/blog/post`, 1));
});

test("slugify handles accents and symbols", () => {
  expect(slugify("Atelier Été & Co")).toBe("atelier-ete-co");
  expect(slugify("!!!")).toBe("site");
});
