import { expect, test } from "bun:test";
import type { Finding } from "../../src/core/types";
import { DEFAULT_DETECTORS } from "../../src/score/registry";
import { DetectorScorer, mergeFindings, scoreFindings } from "../../src/score/scorer";
import { element, page, tracedFlow } from "../helpers/factories";

const finding = (over: Partial<Finding> = {}): Finding => ({
  id: "",
  rule: "tiny-target",
  lens: "visual",
  severity: "minor",
  title: "t",
  fix: "f",
  target: { role: "button", name: "x", text: "", css: "#x" },
  rect: null,
  url: "https://example.com/",
  pages: ["https://example.com/"],
  ...over,
});

test("no findings scores 100", () => {
  expect(scoreFindings([])).toEqual({ structural: 100, visual: 100, overall: 100 });
});

test("repeats of one rule cost at most twice its weight", () => {
  const many = Array.from({ length: 50 }, () =>
    finding({ severity: "critical", rule: "occluded-target" }),
  );
  expect(scoreFindings(many).visual).toBe(70);
  expect(scoreFindings(many).structural).toBe(100);
});

test("findings repeated across pages are merged with their pages", () => {
  const merged = mergeFindings([
    finding(),
    finding({ url: "https://example.com/b", pages: ["https://example.com/b"] }),
    finding({ rule: "captcha", severity: "critical", target: null }),
  ]);
  expect(merged).toHaveLength(2);
  expect(merged[0]?.rule).toBe("captcha");
  expect(merged[0]?.id).toBe("F001");
  expect(merged[1]?.pages).toEqual(["https://example.com/", "https://example.com/b"]);
});

test("flows pay for findings on their own steps only", () => {
  const flow = tracedFlow();
  const result = new DetectorScorer(DEFAULT_DETECTORS).score(
    [
      page({
        url: flow.startUrl,
        elements: [
          element({ css: "#send", occluded: true }),
          element({ css: "#other", text: "", name: "Menu" }),
        ],
      }),
    ],
    [flow],
    [],
  );
  expect(result.findings.map((f) => f.rule).sort()).toEqual([
    "icon-only-control",
    "occluded-target",
  ]);
  expect(result.flows[0]?.score.visual).toBe(85);
  expect(result.score.visual).toBeLessThan(85);
});

test("visual detectors skip pages read without layout (Lightpanda)", () => {
  const scorer = new DetectorScorer(DEFAULT_DETECTORS);
  const snapshot = page({ captcha: true, title: "", layout: false });
  expect(scorer.score([snapshot], [], []).findings.map((f) => f.rule)).toEqual([
    "missing-page-title",
  ]);
});

test("the visual lens covers key pages only", () => {
  const scorer = new DetectorScorer(DEFAULT_DETECTORS);
  const home = page({ url: "https://example.com/" });
  const blog = page({ url: "https://example.com/blog", captcha: true });
  expect(scorer.score([home, blog], [], []).findings).toEqual([]);
  const flow = tracedFlow({ startUrl: "https://example.com/blog" });
  expect(scorer.score([home, blog], [flow], []).findings.map((f) => f.rule)).toEqual(["captcha"]);
});

test("failed flows are capped at 40", () => {
  const result = new DetectorScorer([]).score([], [tracedFlow({ status: "failed" })], []);
  expect(result.flows[0]?.score.overall).toBe(40);
});
