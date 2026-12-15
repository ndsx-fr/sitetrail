import { describe, expect, test } from "bun:test";
import { agentsMdEmitter } from "../../src/emit/agents-md";
import { renderSpec } from "../../src/emit/playwright-spec";
import { DEFAULT_EMITTERS } from "../../src/emit/registry";
import { renderReport } from "../../src/emit/report-html";
import { skillEmitter } from "../../src/emit/skill-md";
import { siteName } from "../../src/pipeline";
import { tracedFlow, trail } from "../helpers/factories";

describe("emitters", () => {
  test("each emitter is deterministic for the same trail", () => {
    for (const emitter of DEFAULT_EMITTERS) {
      expect(emitter.render(trail())).toEqual(emitter.render(trail()));
    }
  });

  test("SKILL.md has frontmatter and asks for confirmation before submit", () => {
    const [file] = skillEmitter.render(trail());
    expect(file?.path).toBe("skills/example-shop/SKILL.md");
    expect(file?.content).toStartWith("---\nname: example-shop\n");
    expect(file?.content).toContain("Submit with the button “Send” — only after the user confirms");
  });

  test("agents.md warns that pixel agents do not read it", () => {
    const [file] = agentsMdEmitter.render(trail());
    expect(file?.content).toContain("Skydive");
    expect(file?.content).toContain("Start: https://example.com/contact");
  });

  test("specs use role locators and only assert the final step", () => {
    const spec = renderSpec(tracedFlow());
    expect(spec).toContain(
      'page.getByRole("textbox", { name: "Email", exact: true }).first().fill("agent.test@example.com")',
    );
    expect(spec).toContain(
      'await expect(page.getByRole("button", { name: "Send", exact: true }).first()).toBeVisible()',
    );
    expect(spec).not.toContain(".click()");
  });

  test("the report escapes site content", () => {
    const html = renderReport(trail());
    expect(html).toContain("Example &lt;Shop&gt;");
    expect(html).not.toContain("Example <Shop>");
  });

  test("failed flows get no spec", () => {
    const files = DEFAULT_EMITTERS.flatMap((e) =>
      e.render(trail({ flows: [tracedFlow({ status: "failed" })] })),
    );
    expect(files.some((f) => f.path.startsWith("flows/"))).toBe(false);
  });
});

test("siteName takes the first part of the title, or the hostname", () => {
  expect(siteName("Atelier | Menuiserie à Lille", "https://a.fr")).toBe("Atelier");
  expect(siteName("", "https://www.a.fr")).toBe("a.fr");
});
