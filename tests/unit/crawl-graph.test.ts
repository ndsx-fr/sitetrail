import { describe, expect, test } from "bun:test";
import { isBlocked } from "../../src/browser/request-policy";
import { PriorityQueue } from "../../src/core/priority-queue";
import { parseRobots } from "../../src/core/robots";
import { parseSitemap } from "../../src/core/sitemap";
import { LinkGraph } from "../../src/crawl/link-graph";
import { parseRobotsDirectives } from "../../src/crawl/page-reader";
import { hrefsInHtml } from "../../src/crawl/raw-html";
import { page } from "../helpers/factories";

describe("sitemaps", () => {
  test("reads page URLs from a urlset, with CDATA and entities", () => {
    const xml = `<urlset><url><loc>https://a.fr/</loc></url><url><loc><![CDATA[https://a.fr/b?x=1&amp;y=2]]></loc></url></urlset>`;
    expect(parseSitemap(xml)).toEqual({
      pages: ["https://a.fr/", "https://a.fr/b?x=1&y=2"],
      sitemaps: [],
    });
  });

  test("reads child sitemaps from an index", () => {
    const xml = `<sitemapindex><sitemap><loc>https://a.fr/s1.xml</loc></sitemap></sitemapindex>`;
    expect(parseSitemap(xml)).toEqual({ pages: [], sitemaps: ["https://a.fr/s1.xml"] });
  });

  test("robots.txt Sitemap lines apply whatever the user agent", () => {
    const policy = parseRobots(
      "Sitemap: https://a.fr/sitemap.xml\nUser-agent: other\nDisallow: /\n",
    );
    expect(policy.sitemaps).toEqual(["https://a.fr/sitemap.xml"]);
    expect(policy.isAllowed("https://a.fr/x")).toBe(true);
  });
});

describe("raw HTML and robots directives", () => {
  test("finds hrefs in any quoting style", () => {
    expect(
      hrefsInHtml(`<a href="/a">A</a><a class=x href='/b'>B</a><a href=/c>C</a><link href="/css">`),
    ).toEqual(["/a", "/b", "/c"]);
  });

  test("merges meta robots and X-Robots-Tag", () => {
    expect(parseRobotsDirectives("index, follow", "")).toEqual({ noindex: false, nofollow: false });
    expect(parseRobotsDirectives("", "noindex")).toEqual({ noindex: true, nofollow: false });
    expect(parseRobotsDirectives("none")).toEqual({ noindex: true, nofollow: true });
  });
});

describe("priority queue", () => {
  test("pops the lowest priority first", () => {
    const queue = new PriorityQueue<number>((n) => n);
    for (const n of [5, 1, 4, 2, 3]) queue.push(n);
    expect([queue.pop(), queue.pop(), queue.pop(), queue.pop(), queue.pop(), queue.pop()]).toEqual([
      1,
      2,
      3,
      4,
      5,
      undefined,
    ]);
  });
});

describe("link graph", () => {
  test("computes click depth, inbound links, aliases and broken links", () => {
    const graph = new LinkGraph("https://a.fr/");
    graph.link("https://a.fr/", "https://a.fr/old");
    graph.alias("https://a.fr/old", "https://a.fr/new");
    graph.link("https://a.fr/new", "https://a.fr/deep");
    graph.link("https://a.fr/new", "https://a.fr/gone");
    graph.markBroken("https://a.fr/gone", 404);
    graph.markInSitemap("https://a.fr/orphan");
    const pages = ["/", "/new", "/deep", "/orphan"].map((path) =>
      page({ url: `https://a.fr${path}` }),
    );
    graph.annotate(pages, true);
    const [home, moved, deep, orphan] = pages;
    expect(home?.graph.depth).toBe(0);
    expect(moved?.graph).toMatchObject({ depth: 1, inbound: 1 });
    expect(deep?.graph.depth).toBe(2);
    expect(moved?.brokenLinks).toEqual([{ url: "https://a.fr/gone", status: 404 }]);
    expect(orphan?.graph).toMatchObject({ depth: -1, inbound: 0, inSitemap: true });
  });
});

describe("request policy", () => {
  test("blocks trackers and, when asked, media; never the site itself", () => {
    expect(isBlocked("https://www.google-analytics.com/g/collect", "xhr", false)).toBe(true);
    expect(isBlocked("https://static.hotjar.com/c.js", "script", false)).toBe(true);
    expect(isBlocked("https://a.fr/video.mp4", "media", true)).toBe(true);
    expect(isBlocked("https://a.fr/app.js", "script", true)).toBe(false);
  });
});
