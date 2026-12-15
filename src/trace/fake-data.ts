import type { FieldInfo } from "../core/types";

/** Clearly fake values, so nobody mistakes a test for a real request. */
export function fakeValue(field: FieldInfo, now = new Date()): string {
  const hint = `${field.fieldName} ${field.name}`.toLowerCase();
  switch (field.type) {
    case "email":
      return "agent.test@example.com";
    case "tel":
      return "+33600000000";
    case "url":
      return "https://example.com";
    case "number":
    case "range":
      return "1";
    case "password":
      return "Sitetrail-Test-1234!";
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
  if (/e-?mail|courriel/.test(hint)) return "agent.test@example.com";
  if (/(t[ée]l|phone|mobile)/.test(hint)) return "+33600000000";
  if (/(pr[ée]nom|first)/.test(hint)) return "Test";
  if (/(nom|name|last)/.test(hint)) return "Agent";
  if (/(soci[ée]t[ée]|company|entreprise)/.test(hint)) return "Example Company";
  if (/(code postal|zip|postal)/.test(hint)) return "59000";
  if (/(ville|city)/.test(hint)) return "Lille";
  if (/(search|recherche|^q\b)/.test(hint)) return "test";
  return "Sitetrail test";
}
