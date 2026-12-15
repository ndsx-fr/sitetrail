import { expect, test } from "bun:test";
import { parseCli } from "../../src/cli-args";

test("defaults and https prefix", () => {
  const cli = parseCli(["example.com"]);
  expect(cli.options).toMatchObject({
    url: "https://example.com",
    maxPages: 30,
    maxDepth: 4,
    concurrency: 4,
    allowSubmit: false,
  });
  expect(cli.failUnder).toBeNull();
});

test("flags are parsed and clamped", () => {
  const cli = parseCli([
    "http://localhost:3000",
    "--max-pages",
    "5",
    "-c",
    "99",
    "--fail-under",
    "70",
    "--json",
  ]);
  expect(cli.options).toMatchObject({ url: "http://localhost:3000", maxPages: 5, concurrency: 16 });
  expect(cli.failUnder).toBe(70);
  expect(cli.quiet).toBe(true);
});

test("engine defaults to auto and is validated", () => {
  expect(parseCli(["a.com"]).options?.engine).toBe("auto");
  expect(parseCli(["a.com", "-e", "lightpanda"]).options?.engine).toBe("lightpanda");
  expect(() => parseCli(["a.com", "--engine", "firefox"])).toThrow();
});

test("no URL means no options", () => {
  expect(parseCli([]).options).toBeNull();
  expect(() => parseCli(["a.com", "--max-pages", "x"])).toThrow();
});
