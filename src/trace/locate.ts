import type { Locator, Page } from "playwright";
import type { LocatorStrategy, Target } from "../core/types";

type AriaRole = Parameters<Page["getByRole"]>[0];
type Scope = Page | Locator;

/**
 * Finds a target the way an agent would: role and name, then label, then visible
 * text, and CSS only as a last resort (resolved from `root`, since paths are absolute). The strategy that worked is part of the trail.
 */
export async function locate(
  scope: Scope,
  target: Target,
  root: Scope = scope,
): Promise<{ locator: Locator; strategy: LocatorStrategy } | null> {
  const attempts: Array<[LocatorStrategy, () => Locator]> = [];
  if (target.role && target.role !== "generic" && target.name) {
    attempts.push([
      "role",
      () => scope.getByRole(target.role as AriaRole, { name: target.name, exact: true }),
    ]);
  }
  if (target.name) attempts.push(["label", () => scope.getByLabel(target.name, { exact: true })]);
  if (target.text) attempts.push(["text", () => scope.getByText(target.text, { exact: true })]);
  if (target.css) attempts.push(["css", () => root.locator(target.css)]);

  for (const [strategy, make] of attempts) {
    const locator = make();
    const count = await locator.count().catch(() => 0);
    if (count > 0) return { locator: locator.first(), strategy };
  }
  return null;
}
