/**
 * Helpers for the HTML `autocomplete` attribute (WHATWG autofill tokens).
 * Language-independent: a form field tagged `autocomplete="email"` is an email field
 * whatever its label or name says.
 */

/** Address tokens, see https://html.spec.whatwg.org/multipage/form-control-infrastructure.html#autofill-detail-tokens */
export const ADDRESS_TOKENS: ReadonlySet<string> = new Set([
  "street-address",
  "address-line1",
  "address-line2",
  "address-line3",
  "address-level1",
  "address-level2",
  "address-level3",
  "address-level4",
  "postal-code",
  "country",
  "country-name",
]);

/**
 * The field name of an autocomplete value: its last whitespace-separated token
 * (the optional section and address-type prefixes come before it).
 * Returns "" when there is none, or when it is "on" / "off".
 */
export function autofillToken(value: string): string {
  const tokens = value.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const last = tokens.at(-1) ?? "";
  return last === "on" || last === "off" ? "" : last;
}

/** Payment card tokens (cc-number, cc-exp, cc-csc, cc-name, ...). */
export function isPaymentToken(token: string): boolean {
  return token.toLowerCase().startsWith("cc-");
}
