import type { Finding, Step, Target, TracedFlow, Trail } from "../core/types";

export const quote = (value: string) => `“${value}”`;

export function describeTarget(target: Target): string {
  const label = target.name || target.text;
  const kind =
    target.role === "textbox" || target.role === "searchbox" || target.role === "spinbutton"
      ? "field"
      : target.role === "combobox" || target.role === "listbox"
        ? "dropdown"
        : target.role === "generic"
          ? "element"
          : target.role;
  return label ? `the ${kind} ${quote(label)}` : `the ${kind} at \`${target.css}\``;
}

/** One plain-language instruction per step, shared by SKILL.md and agents.md. */
export function describeStep(step: Step): string {
  const target = step.target ? describeTarget(step.target) : "";
  switch (step.action) {
    case "goto":
      return `Open ${step.url}`;
    case "fill":
      return `Fill ${target} (example: \`${step.value}\`)`;
    case "select":
      return `Choose an option in ${target}`;
    case "check":
      return `Check ${target}`;
    case "click":
      return `Click ${target}`;
    case "submit":
      return `Submit with ${target}`;
  }
}

export function pitfallsFor(flow: TracedFlow, trail: Trail): Finding[] {
  const touched = new Set(flow.steps.flatMap((s) => (s.target ? [s.target.css] : [])));
  return trail.findings.filter(
    (f) =>
      f.pages.includes(flow.startUrl) &&
      ((f.target && touched.has(f.target.css)) || f.target === null),
  );
}
