import { autofillToken } from "../../core/autofill";
import type { ElementInfo, FieldInfo, FindingDraft } from "../../core/types";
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

const SKIPPED_FIELD_TYPES = new Set([
  "hidden",
  "checkbox",
  "radio",
  "search",
  "submit",
  "button",
  "reset",
  "image",
  "file",
]);

/** Personal-data fields, the autofill token each should carry. The first matching entry wins. */
const PERSONAL_DATA_FIELDS: readonly {
  what: string;
  inputType?: string;
  hint: RegExp;
  token: string;
}[] = [
  { what: "email", inputType: "email", hint: /e-?mail|courriel/i, token: "email" },
  {
    what: "phone",
    inputType: "tel",
    hint: /phone|t[ée]l[ée]phone|\btel\b|\btél\b|mobile|portable/i,
    token: "tel",
  },
  { what: "first name", hint: /first.?name|given.?name|pr[ée]nom/i, token: "given-name" },
  {
    what: "last name",
    hint: /last.?name|surname|family.?name|nom de famille/i,
    token: "family-name",
  },
  { what: "name", hint: /full.?name|nom complet|\bnom\b/i, token: "name" },
  {
    what: "company",
    hint: /company|organi[sz]ation|soci[ée]t[ée]|entreprise/i,
    token: "organization",
  },
  { what: "address", hint: /street|address|adresse|\brue\b/i, token: "street-address" },
  { what: "postal code", hint: /postal|postcode|\bzip\b/i, token: "postal-code" },
  { what: "city", hint: /\bcity\b|\bville\b/i, token: "address-level2" },
  { what: "country", hint: /country|\bpays\b/i, token: "country-name" },
];

const PASSWORD_FIX =
  'Add autocomplete="new-password" on a signup form, or autocomplete="current-password" on a login form.';

function personalDataKind(field: FieldInfo): { what: string; fix: string } | null {
  if (SKIPPED_FIELD_TYPES.has(field.type) || field.role === "searchbox") return null;
  if (field.type === "password") return { what: "password", fix: PASSWORD_FIX };
  const label = `${field.name} ${field.fieldName}`;
  if (/search|recherche|card|carte/i.test(label)) return null;
  const entry = PERSONAL_DATA_FIELDS.find(
    (candidate) => candidate.inputType === field.type || candidate.hint.test(label),
  );
  if (!entry) return null;
  return {
    what: entry.what,
    fix: `Add autocomplete="${entry.token}" so browsers and agents can fill it.`,
  };
}

export const missingAutocomplete: Detector = {
  rule: "missing-autocomplete",
  lens: "structural",
  detect: (page) =>
    page.forms.flatMap((form) =>
      form.fields.flatMap<FindingDraft>((field) => {
        const kind = personalDataKind(field);
        if (!kind || autofillToken(field.autocomplete) !== "") return [];
        return [
          {
            rule: "missing-autocomplete",
            lens: "structural",
            severity: "minor",
            title: `The ${kind.what} field has no autocomplete attribute`,
            fix: kind.fix,
            target: { role: field.role, name: field.name, text: field.text, css: field.css },
            rect: null,
          },
        ];
      }),
    ),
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
