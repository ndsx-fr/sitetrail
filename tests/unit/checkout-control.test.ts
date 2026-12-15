import { describe, expect, test } from "bun:test";
import { nextCheckoutControl } from "../../src/trace/tracer";
import { element, form } from "../helpers/factories";

const link = (name: string, href: string, css = `#${name.replace(/\W/g, "")}`) =>
  element({ role: "link", tag: "a", name, text: name, href, css });

describe("nextCheckoutControl", () => {
  test("follows the cart counter the add-to-cart click changed, whatever its language", () => {
    const before = { elements: [link("カート (0)", "/k", "#cart"), link("ホーム", "/", "#home")] };
    const after = {
      elements: [link("カート (1)", "/k", "#cart"), link("ホーム", "/", "#home")],
      forms: [],
    };
    expect(nextCheckoutControl(after, before)?.css).toBe("#cart");
  });

  test("prefers a link inside a mini-cart that just opened", () => {
    const before = { elements: [link("Home", "/", "#home")] };
    const after = {
      elements: [
        link("Home", "/", "#home"),
        element({ role: "button", name: "×", text: "×", css: "#close" }),
        link("Zur Kasse", "/k", "#drawer-go"),
      ],
      forms: [],
    };
    expect(nextCheckoutControl(after, before)?.css).toBe("#drawer-go");
  });

  test("recognizes the platform's checkout button by its name, not its label", () => {
    const submit = element({
      role: "button",
      name: "レジに進む",
      text: "レジに進む",
      css: "#go",
      formIndex: 0,
    });
    const snapshot = {
      elements: [link("ホーム", "/", "#home"), submit],
      forms: [form({ controlNames: ["updates[]", "checkout"], submit: { ...submit } })],
    };
    expect(nextCheckoutControl(snapshot, null)?.css).toBe("#go");
  });

  test("falls back to the links that belong to the page, not to the site navigation", () => {
    const productPage = { elements: [link("Hem", "/", "#home"), link("Varukorg", "/v", "#cart")] };
    const cartPage = {
      elements: [
        link("Hem", "/", "#home"),
        link("Varukorg", "/v", "#cart"),
        link("Till kassan", "/k"),
      ],
      forms: [],
    };
    expect(nextCheckoutControl(cartPage, null, new Set(["#cart"]), productPage)?.name).toBe(
      "Till kassan",
    );
  });

  test("trusts the platform's markup over everything else", () => {
    const snapshot = {
      elements: [
        link("Cart", "/cart", "#cart"),
        element({
          role: "link",
          name: "Ολοκλήρωση",
          text: "Ολοκλήρωση",
          href: "/x",
          css: "#go",
          commerce: "checkout",
        }),
        element({
          role: "button",
          name: "Προσθήκη",
          text: "Προσθήκη",
          css: "#add",
          commerce: "add-to-cart",
        }),
      ],
      forms: [],
    };
    expect(nextCheckoutControl(snapshot, null)?.css).toBe("#go");
    const onlyAdd = {
      elements: [snapshot.elements[2] as (typeof snapshot.elements)[number]],
      forms: [],
    };
    expect(nextCheckoutControl(onlyAdd, { elements: [] })).toBeNull();
  });

  test("never picks a payment or order button", () => {
    const snapshot = {
      elements: [element({ role: "button", name: "Pay now", text: "Pay now", css: "#pay" })],
      forms: [],
    };
    expect(nextCheckoutControl(snapshot, null)).toBeNull();
  });
});
