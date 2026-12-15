import { describe, expect, test } from "bun:test";
import { classifyForm, HeuristicDiscoverer } from "../../src/discover/discoverer";
import { element, field, form, page } from "../helpers/factories";

const email = field({ type: "email", name: "Email", fieldName: "email", css: "#email" });
const ctx = { url: "https://example.com/", title: "Example" };

describe("classifyForm", () => {
  test("recognizes common form shapes", () => {
    expect(classifyForm(form({ fields: [email, field({ tag: "textarea", type: "" })] }), ctx)).toBe(
      "contact",
    );
    expect(classifyForm(form({ fields: [email] }), ctx)).toBe("newsletter");
    expect(classifyForm(form({ fields: [email, field({ type: "password" })] }), ctx)).toBe("login");
    expect(
      classifyForm(
        form({
          fields: [email, field(), field({ type: "password" }), field({ type: "password" })],
        }),
        ctx,
      ),
    ).toBe("signup");
    expect(
      classifyForm(form({ fields: [field({ type: "search", role: "searchbox" })] }), ctx),
    ).toBe("search");
    expect(classifyForm(form({ fields: [email, field({ type: "date" })] }), ctx)).toBe("booking");
    expect(
      classifyForm(form({ fields: [email, field({ tag: "textarea", type: "" })] }), {
        ...ctx,
        url: "https://example.com/devis",
      }),
    ).toBe("quote");
  });
  test("ignores forms it does not understand", () => {
    expect(classifyForm(form({ fields: [field(), field()] }), ctx)).toBeNull();
    expect(classifyForm(form({ fields: [] }), ctx)).toBeNull();
  });
});

describe("HeuristicDiscoverer", () => {
  test("dedupes the same footer form across pages and finds CTAs", () => {
    const footer = form({ fields: [email] });
    const flows = new HeuristicDiscoverer().discover([
      page({
        url: "https://example.com/",
        forms: [footer],
        elements: [
          element({
            role: "link",
            name: "Réserver",
            text: "Réserver",
            href: "https://example.com/book",
          }),
        ],
      }),
      page({ url: "https://example.com/about", forms: [footer] }),
    ]);
    expect(flows.map((f) => f.id)).toEqual(["newsletter", "booking"]);
    expect(flows[1]?.cta?.name).toBe("Réserver");
  });
  test("skips a CTA when its target page already has a form flow", () => {
    const flows = new HeuristicDiscoverer().discover([
      page({
        elements: [
          element({
            role: "link",
            name: "Contact",
            text: "Contact",
            href: "https://example.com/contact",
          }),
        ],
      }),
      page({
        url: "https://example.com/contact",
        forms: [form({ fields: [email, field({ type: "password" })] })],
      }),
    ]);
    expect(flows.map((f) => f.kind)).toEqual(["login"]);
  });
});
