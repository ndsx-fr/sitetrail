import { autofillToken, isPaymentToken } from "../core/autofill";
import type { FieldInfo } from "../core/types";

const TEST_EMAIL = "agent.test@example.com";
const TEST_PHONE = "+33600000000";
const TEST_PASSWORD = "Sitetrail-Test-1234!";

/** Values keyed by autofill field name. Checked before any label or name heuristic. */
const AUTOFILL_VALUES: ReadonlyMap<string, string> = new Map([
  ["email", TEST_EMAIL],
  ["tel", TEST_PHONE],
  ["tel-national", TEST_PHONE],
  ["given-name", "Test"],
  ["family-name", "Agent"],
  ["name", "Test Agent"],
  ["organization", "Example Company"],
  ["street-address", "1 rue de Test"],
  ["address-line1", "1 rue de Test"],
  ["address-level2", "Lille"],
  ["address-level1", "Hauts-de-France"],
  ["postal-code", "59000"],
  ["country", "FR"],
  ["country-name", "France"],
  ["url", "https://example.com"],
  ["username", "sitetrail-test"],
  ["bday", "1990-06-15"],
  ["new-password", TEST_PASSWORD],
  ["current-password", TEST_PASSWORD],
]);

/** Clearly fake values, so nobody mistakes a test for a real request. */
export function fakeValue(field: FieldInfo, now = new Date()): string {
  const token = autofillToken(field.autocomplete);
  if (isPaymentToken(token)) return "";
  const autofillValue = AUTOFILL_VALUES.get(token);
  if (autofillValue !== undefined) return autofillValue;
  const hint = `${field.fieldName} ${field.name}`.toLowerCase();
  switch (field.type) {
    case "email":
      return TEST_EMAIL;
    case "tel":
      return TEST_PHONE;
    case "url":
      return "https://example.com";
    case "number":
    case "range":
      return "1";
    case "password":
      return TEST_PASSWORD;
    case "search":
      return "test";
    case "date": {
      const date = new Date(now.getTime() + 14 * 86_400_000);
      return date.toISOString().slice(0, 10);
    }
    case "time":
      return "10:00";
    case "datetime-local":
      return `${new Date(now.getTime() + 14 * 86_400_000).toISOString().slice(0, 10)}T10:00`;
  }
  if (field.tag === "textarea")
    return "Sitetrail test message from an automated agent-readiness scan. Please ignore.";
  if (/e-?mail|courriel/.test(hint)) return TEST_EMAIL;
  if (/(t[ée]l|phone|mobile)/.test(hint)) return TEST_PHONE;
  if (/(pr[ée]nom|first)/.test(hint)) return "Test";
  if (/(nom|name|last)/.test(hint)) return "Agent";
  if (/(soci[ée]t[ée]|company|entreprise)/.test(hint)) return "Example Company";
  if (/(code postal|zip|postal)/.test(hint)) return "59000";
  if (/(ville|city)/.test(hint)) return "Lille";
  if (/(search|recherche|^q\b)/.test(hint)) return "test";
  return "Sitetrail test";
}
