import { slugify } from "../core/url";
import { describeStep, pitfallsFor } from "./describe";
import type { Emitter } from "./emitter";

/** A ChatGPT / Codex skill that teaches an agent how to use the site. */
export const skillEmitter: Emitter = {
  name: "skill",
  render(trail) {
    const slug = slugify(trail.site.name);
    const tasks = trail.flows.map((f) => f.goal.toLowerCase()).join(", ");
    const lines = [
      "---",
      `name: ${slug}`,
      `description: How to complete tasks on ${trail.site.origin}${tasks ? `: ${tasks}` : ""}. Use when the user asks to do any of these on ${trail.site.name}.`,
      "---",
      "",
      `# Using ${trail.site.name}`,
      "",
      `Site: ${trail.site.origin}`,
      "",
      "Always confirm with the user before the final submit step: it sends real data to the business.",
      "",
    ];
    for (const flow of trail.flows) {
      lines.push(`## ${flow.goal}`, "");
      flow.steps.forEach((step, i) => {
        lines.push(
          `${i + 1}. ${describeStep(step)}${step.action === "submit" ? " — only after the user confirms" : ""}`,
        );
      });
      const pitfalls = pitfallsFor(flow, trail);
      if (pitfalls.length > 0) {
        lines.push("", "Watch out:");
        for (const f of pitfalls) lines.push(`- ${f.title}.`);
      }
      lines.push("");
    }
    if (trail.flows.length === 0) lines.push("No key flows were found on this site yet.", "");
    return [{ path: `skills/${slug}/SKILL.md`, content: lines.join("\n") }];
  },
};
