import { describe, expect, test } from "bun:test";
import { ADDRESS_TOKENS, autofillToken, isPaymentToken } from "../../src/core/autofill";
import type { FieldInfo } from "../../src/core/types";
import { fakeValue } from "../../src/trace/fake-data";
import { field } from "../helpers/factories";

describe("autofillToken", () => {
  test("returns the last token, which is the field name", () => {
    expect(autofillToken("email")).toBe("email");
    expect(autofillToken("shipping street-address")).toBe("street-address");
    expect(autofillToken("section-a billing postal-code")).toBe("postal-code");
    expect(autofillToken("  Shipping   Given-Name  ")).toBe("given-name");
  });
  test("ignores on and off, and empty values", () => {
    expect(autofillToken("on")).toBe("");
    expect(autofillToken("off")).toBe("");
    expect(autofillToken("section-a off")).toBe("");
    expect(autofillToken("")).toBe("");
    expect(autofillToken("   ")).toBe("");
  });
});

describe("ADDRESS_TOKENS and isPaymentToken", () => {
  test("lists address tokens", () => {
    for (const token of ["street-address", "address-level2", "postal-code", "country-name"]) {
      expect(ADDRESS_TOKENS.has(token)).toBe(true);
    }
    expect(ADDRESS_TOKENS.has("email")).toBe(false);
  });
  test("flags payment tokens only", () => {
    expect(isPaymentToken("cc-number")).toBe(true);
    expect(isPaymentToken("cc-csc")).toBe(true);
    expect(isPaymentToken("cc-name")).toBe(true);
    expect(isPaymentToken("name")).toBe(false);
    expect(isPaymentToken("")).toBe(false);
  });
});

describe("fakeValue with autocomplete tokens", () => {
  const withToken = (autocomplete: string, over: Partial<FieldInfo> = {}) =>
    field({ fieldName: "f1", name: "x", autocomplete, ...over });

  test("maps autofill tokens to fake values regardless of label", () => {
    expect(fakeValue(withToken("email"))).toBe("agent.test@example.com");
    expect(fakeValue(withToken("tel"))).toBe("+33600000000");
    expect(fakeValue(withToken("tel-national"))).toBe("+33600000000");
    expect(fakeValue(withToken("given-name"))).toBe("Test");
    expect(fakeValue(withToken("family-name"))).toBe("Agent");
    expect(fakeValue(withToken("name"))).toBe("Test Agent");
    expect(fakeValue(withToken("organization"))).toBe("Example Company");
    expect(fakeValue(withToken("postal-code"))).toBe("59000");
    expect(fakeValue(withToken("address-level2"))).toBe("Lille");
    expect(fakeValue(withToken("street-address"))).toBe("1 rue de Test");
    expect(fakeValue(withToken("country"))).toBe("FR");
  });
  test("uses the last token of a multi-token autocomplete value", () => {
    expect(fakeValue(withToken("shipping postal-code"))).toBe("59000");
  });
  test("a token wins over a misleading type", () => {
    expect(fakeValue(withToken("email", { type: "text" }))).toBe("agent.test@example.com");
  });
  test("never produces card values", () => {
    expect(fakeValue(withToken("cc-number", { type: "text" }))).toBe("");
    expect(fakeValue(withToken("cc-exp", { type: "text" }))).toBe("");
    expect(fakeValue(withToken("section-a cc-csc", { type: "text" }))).toBe("");
  });
  test("falls back to the type and then the label heuristics without a token", () => {
    expect(fakeValue(withToken("", { type: "email" }))).toBe("agent.test@example.com");
    expect(fakeValue(withToken("", { name: "Téléphone" }))).toBe("+33600000000");
    expect(fakeValue(withToken("", { name: "Code postal" }))).toBe("59000");
  });
});
