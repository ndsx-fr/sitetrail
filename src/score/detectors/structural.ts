import type { ElementInfo, FindingDraft } from "../../core/types";
import type { Detector } from "../detector";

const CONTROL_ROLES = new Set([
  "button",
  "link",
  "menuitem",
  "tab",
  "checkbox",
  "radio",
  "switch",
  "combobox",
]);

const target = (el: ElementInfo) => ({ role: el.role, name: el.name, text: el.text, css: el.css });

export const unnamedControl: Detector = {
  rule: "unnamed-control",
  lens: "structural",
  detect: (page) =>
    page.elements
      .filter((el) => el.visible && CONTROL_ROLES.has(el.role) && !el.name)
      .map<FindingDraft>((el) => ({
        rule: "unnamed-control",
        lens: "structural",
        severity: "critical",
        title: `A ${el.role} has no accessible name`,
        fix: 'Add visible text, or an aria-label describing the action ("Open cart", "Close").',
        target: target(el),
        rect: el.rect,
      })),
};

export const unlabeledField: Detector = {
  rule: "unlabeled-field",
  lens: "structural",
  detect: (page) =>
    page.forms.flatMap((form) =>
      form.fields
        .filter((field) => !field.name)
        .map<FindingDraft>((field) => ({
          rule: "unlabeled-field",
          lens: "structural",
          severity: "major",
          title: `A ${field.type || field.tag} field has no label`,
          fix: 'Add a <label for="…"> with a clear text. Placeholders are not labels.',
          target: { role: field.role, name: "", text: "", css: field.css },
          rect: null,
        })),
    ),
};

export const placeholderOnlyField: Detector = {
  rule: "placeholder-only-label",
  lens: "visual",
  detect: (page) =>
    page.elements
      .filter((el) => el.visible && el.formIndex >= 0 && el.nameSource === "placeholder")
      .map<FindingDraft>((el) => ({
        rule: "placeholder-only-label",
        lens: "visual",
        severity: "minor",
        title: "This field is labeled only by its placeholder, which disappears once filled",
        fix: "Add a visible label above the field so agents can re-check what they typed.",
        target: target(el),
        rect: el.rect,
      })),
};

export const nonSemanticClickable: Detector = {
  rule: "non-semantic-clickable",
  lens: "structural",
  detect: (page) =>
    page.elements
      .filter((el) => el.visible && el.nonSemanticClickable)
      .map<FindingDraft>((el) => ({
        rule: "non-semantic-clickable",
        lens: "structural",
        severity: "major",
        title: `A clickable <${el.tag}> is not a link or a button`,
        fix: "Use <a href> for navigation and <button> for actions, so agents know it is clickable.",
        target: target(el),
        rect: el.rect,
      })),
};

export const formWithoutSubmit: Detector = {
  rule: "form-without-submit",
  lens: "structural",
  detect: (page) =>
    page.forms
      .filter((form) => form.fields.length > 0 && !form.submit)
      .map<FindingDraft>((form) => ({
        rule: "form-without-submit",
        lens: "structural",
        severity: "major",
        title: "A form has no submit button",
        fix: 'Add a <button type="submit"> with a clear label ("Send", "Request a quote").',
        target: { role: "form", name: "", text: "", css: form.css },
        rect: null,
      })),
};

export const missingTitle: Detector = {
  rule: "missing-page-title",
  lens: "structural",
  detect: (page) =>
    page.title
      ? []
      : [
          {
            rule: "missing-page-title",
            lens: "structural",
            severity: "minor",
            title: "The page has no <title>",
            fix: "Give every page a unique, descriptive <title>.",
            target: null,
            rect: null,
          },
        ],
};

export const missingLang: Detector = {
  rule: "missing-lang",
  lens: "structural",
  detect: (page) =>
    page.lang
      ? []
      : [
          {
            rule: "missing-lang",
            lens: "structural",
            severity: "minor",
            title: "The page does not declare its language",
            fix: 'Add lang="fr" (or the right language) to the <html> element.',
            target: null,
            rect: null,
          },
        ],
};
