import { describe, expect, test } from "bun:test";
import { hasCalendar, isDateLabel, monthNames } from "../../src/discover/calendar";
import { classifyForm, HeuristicDiscoverer, isAddToCartForm } from "../../src/discover/discoverer";
import { element, field, form, page } from "../helpers/factories";

const email = field({ type: "email", name: "Email", fieldName: "email", css: "#email" });
const ctx = { url: "https://example.com/", title: "Example" };

const dateButtons = (count: number) =>
  Array.from({ length: count }, (_, index) =>
    element({
      role: "button",
      name: `${index + 1} dezembro de 2026`,
      text: `${index + 1}`,
      css: `#day-${index}`,
    }),
  );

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

describe("classifyForm with autocomplete tokens", () => {
  test("classifies by autofill token when labels and names are meaningless", () => {
    const opaque = { fieldName: "f1", name: "x" };
    expect(
      classifyForm(
        form({
          fields: [
            field({ ...opaque, autocomplete: "email" }),
            field({ ...opaque, type: "password", autocomplete: "new-password" }),
          ],
        }),
        ctx,
      ),
    ).toBe("signup");
    expect(
      classifyForm(
        form({
          fields: [
            field({ ...opaque, autocomplete: "username" }),
            field({ ...opaque, type: "password", autocomplete: "current-password" }),
          ],
        }),
        ctx,
      ),
    ).toBe("login");
  });
  test("new-password wins over current-password in the same form", () => {
    expect(
      classifyForm(
        form({
          fields: [
            field({ type: "password", autocomplete: "current-password" }),
            field({ type: "password", autocomplete: "new-password" }),
          ],
        }),
        ctx,
      ),
    ).toBe("signup");
  });
  test("address tokens plus an email token make a checkout, in German too", () => {
    const germanAddress = { name: "Lieferanschrift", fieldName: "f2" };
    expect(
      classifyForm(
        form({
          fields: [
            field({ fieldName: "f1", name: "Kontakt", type: "text", autocomplete: "email" }),
            field({ ...germanAddress, autocomplete: "shipping street-address" }),
            field({ fieldName: "f3", name: "PLZ", autocomplete: "shipping postal-code" }),
            field({ fieldName: "f4", name: "Land", autocomplete: "shipping country" }),
          ],
        }),
        ctx,
      ),
    ).toBe("checkout");
  });
  test("a field counts once even when both the token and the regex match", () => {
    expect(
      classifyForm(
        form({
          fields: [
            field({ type: "email", autocomplete: "email" }),
            field({ fieldName: "address", autocomplete: "street-address" }),
          ],
        }),
        ctx,
      ),
    ).toBeNull();
  });
  test("a tel token counts as a phone for booking", () => {
    expect(
      classifyForm(
        form({
          fields: [
            field({ fieldName: "f1", type: "text", autocomplete: "tel-national" }),
            field({ fieldName: "f2", type: "date" }),
            field({ fieldName: "f3", type: "text", autocomplete: "email" }),
          ],
        }),
        ctx,
      ),
    ).toBe("booking");
  });
  test("any payment token makes a checkout", () => {
    expect(
      classifyForm(
        form({
          fields: [
            field({ fieldName: "f1", autocomplete: "cc-number" }),
            field({ fieldName: "f2", autocomplete: "cc-exp" }),
            field({ fieldName: "f3", autocomplete: "cc-csc" }),
          ],
        }),
        { url: "https://example.com/", title: "Paiement" },
      ),
    ).toBe("checkout");
    expect(
      classifyForm(
        form({ fields: [field({ fieldName: "f1", autocomplete: "section-a cc-number" })] }),
        ctx,
      ),
    ).toBe("checkout");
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
describe("calendar vocabulary", () => {
  test("monthNames gives the locale's months, lowercased", () => {
    expect(monthNames("pt-PT")).toContain("dezembro");
    expect(monthNames("fr")).toContain("décembre");
  });
  test("monthNames always includes English and survives an invalid tag", () => {
    expect(monthNames("pt-PT")).toContain("december");
    expect(() => monthNames("xx-invalid!!")).not.toThrow();
    expect(monthNames("xx-invalid!!")).toContain("december");
    expect(monthNames("")).toContain("december");
  });
  test("isDateLabel recognizes day and month labels, and nothing else", () => {
    expect(isDateLabel("15 dezembro de 2026 : ocupado", "pt-PT")).toBe(true);
    expect(isDateLabel("Dezember 3", "de")).toBe(true);
    expect(isDateLabel("2026-12-15", "")).toBe(true);
    expect(isDateLabel("15/12/2026", "fr")).toBe(true);
    expect(isDateLabel("Mês seguinte", "pt-PT")).toBe(false);
    expect(isDateLabel("Remember 15 things", "en")).toBe(false);
  });
  test("hasCalendar needs a grid of date labels", () => {
    expect(hasCalendar(page({ lang: "pt-PT", elements: dateButtons(20) }))).toBe(true);
    expect(hasCalendar(page({ lang: "pt-PT", elements: dateButtons(5) }))).toBe(false);
  });
});

describe("calendar booking", () => {
  const home = (href: string) =>
    page({
      url: "https://example.com/",
      lang: "pt-PT",
      elements: [
        element({
          role: "link",
          name: "Reservar uma estadia",
          text: "Reservar uma estadia",
          href,
        }),
      ],
    });
  const calendarPage = page({
    url: "https://example.com/reserver",
    lang: "pt-PT",
    elements: dateButtons(20),
  });

  test("starts from the link that leads to a form-less calendar", () => {
    const flows = new HeuristicDiscoverer().discover([
      home("https://example.com/reserver"),
      calendarPage,
    ]);
    expect(flows).toHaveLength(1);
    expect(flows[0]).toMatchObject({
      id: "booking",
      kind: "booking",
      startUrl: "https://example.com/",
      formIndex: -1,
      cta: { name: "Reservar uma estadia" },
    });
  });
  test("matches a link whose query differs from the calendar URL", () => {
    const flows = new HeuristicDiscoverer().discover([
      home("https://example.com/reserver?unitId=12"),
      calendarPage,
    ]);
    expect(flows).toHaveLength(1);
    expect(flows[0]?.cta?.name).toBe("Reservar uma estadia");
  });
  test("produces nothing when the calendar page is absent", () => {
    expect(new HeuristicDiscoverer().discover([home("https://example.com/reserver")])).toEqual([]);
  });
  test("keeps the vocabulary booking flow instead of adding a calendar one", () => {
    const flows = new HeuristicDiscoverer().discover([
      page({
        url: "https://example.com/",
        elements: [
          element({ role: "link", name: "Réserver", text: "Réserver", href: "/reserver" }),
        ],
      }),
      calendarPage,
    ]);
    expect(flows.map((flow) => flow.cta?.name)).toEqual(["Réserver"]);
  });
});

describe("isAddToCartForm", () => {
  test("recognizes add-to-cart endpoints whatever the label", () => {
    expect(isAddToCartForm(form({ action: "/cart/add" }))).toBe(true);
    expect(isAddToCartForm(form({ action: "https://shop.example/cart/add.js" }))).toBe(true);
    expect(isAddToCartForm(form({ action: "/panier/ajouter" }))).toBe(true);
    expect(isAddToCartForm(form({ action: "/index.php?controller=cart&add=1" }))).toBe(true);
    expect(isAddToCartForm(form({ action: "/?add-to-cart=42" }))).toBe(true);
  });
  test("recognizes the add-to-cart field markers", () => {
    expect(isAddToCartForm(form({ fields: [field({ fieldName: "add-to-cart" })] }))).toBe(true);
    expect(
      isAddToCartForm(form({ fields: [field({ fieldName: "id" }), field({ fieldName: "add" })] })),
    ).toBe(true);
  });
  test("recognizes platform markers on hidden inputs and submit buttons", () => {
    expect(isAddToCartForm(form({ controlNames: ["form_type", "id", "add"] }))).toBe(true);
    expect(isAddToCartForm(form({ controlNames: ["add-to-cart"] }))).toBe(true);
    expect(isAddToCartForm(form({ controlNames: ["id"] }))).toBe(false);
  });
  test("ignores forms that only look similar", () => {
    expect(isAddToCartForm(form({ action: "/cart" }))).toBe(false);
    expect(isAddToCartForm(form({ action: "/panier/ajouter-un-avis" }))).toBe(false);
    expect(isAddToCartForm(form({ action: "/index.php?controller=cart" }))).toBe(false);
    expect(isAddToCartForm(form({ fields: [field({ fieldName: "id" })] }))).toBe(false);
  });
});
describe("purchase journey", () => {
  const variantForm = (submitName: string, action = "") =>
    form({
      action,
      fields: [field({ tag: "select", type: "", fieldName: "size", options: ["S", "M"] })],
      submit: { role: "button", name: submitName, text: submitName, css: "#buy" },
    });
  test("finds a Shopify add-to-cart form whose label is in Japanese", () => {
    const flows = new HeuristicDiscoverer().discover([
      page({
        url: "https://shop.example/products/tee",
        forms: [
          form({
            action: "/cart/add",
            fields: [field({ type: "number", fieldName: "quantity" })],
            submit: { role: "button", name: "カートに追加", text: "カートに追加", css: "#add" },
          }),
        ],
      }),
    ]);
    expect(flows).toHaveLength(1);
    expect(flows[0]).toMatchObject({
      kind: "checkout",
      startUrl: "https://shop.example/products/tee",
      formIndex: -1,
      cta: { name: "カートに追加" },
    });
  });
  test("finds a Shopify add-to-cart form whose German label the vocabulary misses", () => {
    const flows = new HeuristicDiscoverer().discover([
      page({
        forms: [
          form({
            action: "/cart/add.js",
            submit: { role: "button", name: "Zum Warenkorb hinzufügen", text: "", css: "#add" },
          }),
        ],
      }),
    ]);
    expect(flows[0]?.kind).toBe("checkout");
    expect(flows[0]?.cta?.name).toBe("Zum Warenkorb hinzufügen");
  });
  test("finds a WooCommerce add-to-cart form", () => {
    const flows = new HeuristicDiscoverer().discover([
      page({
        forms: [
          form({
            fields: [
              field({ type: "number", fieldName: "quantity" }),
              field({ type: "", fieldName: "add-to-cart" }),
            ],
            submit: { role: "button", name: "Lägg i varukorg", text: "", css: "#add" },
          }),
        ],
      }),
    ]);
    expect(flows[0]?.kind).toBe("checkout");
    expect(flows[0]?.cta?.name).toBe("Lägg i varukorg");
  });
  test("still finds an add-to-cart button by its label", () => {
    const flows = new HeuristicDiscoverer().discover([
      page({
        elements: [
          element({
            role: "button",
            name: "Ajouter au panier",
            text: "Ajouter au panier",
            css: "#cart",
          }),
        ],
      }),
    ]);
    expect(flows.map((f) => f.kind)).toEqual(["checkout"]);
    expect(flows[0]?.cta?.name).toBe("Ajouter au panier");
  });
  test("prefers a structural form on a later page over a label on an earlier page", () => {
    const flows = new HeuristicDiscoverer().discover([
      page({
        url: "https://shop.example/",
        elements: [element({ name: "Add to cart", text: "Add to cart", css: "#cart" })],
      }),
      page({
        url: "https://shop.example/products/tee",
        forms: [
          form({
            action: "/cart/add",
            submit: { role: "button", name: "カートに追加", text: "", css: "#add" },
          }),
        ],
      }),
    ]);
    expect(flows[0]?.startUrl).toBe("https://shop.example/products/tee");
  });
  test("uses the only product form with a variant as the add-to-cart when product data is present", () => {
    const flows = new HeuristicDiscoverer().discover([
      page({ productData: true, forms: [variantForm("Jetzt kaufen")] }),
    ]);
    expect(flows).toHaveLength(1);
    expect(flows[0]?.kind).toBe("checkout");
    expect(flows[0]?.cta?.name).toBe("Jetzt kaufen");
  });
  test("never takes a form asking for personal data as the add-to-cart", () => {
    const request = form({
      action: "/demande",
      fields: [
        field({ tag: "select", type: "", name: "Sujet", options: ["Prix", "Délai"] }),
        field({ type: "email", name: "E-mail", fieldName: "email" }),
      ],
      submit: { role: "button", name: "Envoyer", text: "Envoyer", css: "#send" },
    });
    const flows = new HeuristicDiscoverer().discover([
      page({ productData: true, forms: [request] }),
    ]);
    expect(flows.some((f) => f.addsToCart)).toBe(false);
  });
  test("starts the purchase at a control the platform marks as add-to-cart, whatever its label", () => {
    const flows = new HeuristicDiscoverer().discover([
      page({
        url: "https://shop.example/",
        elements: [
          element({ name: "Ajouter au panier", text: "Ajouter au panier", css: "#label" }),
        ],
      }),
      page({
        url: "https://shop.example/products/tee",
        elements: [
          element({
            name: "Προσθήκη στο καλάθι",
            text: "Προσθήκη στο καλάθι",
            css: "#marked",
            commerce: "add-to-cart",
          }),
        ],
      }),
    ]);
    expect(flows[0]?.startUrl).toBe("https://shop.example/products/tee");
    expect(flows[0]?.cta?.css).toBe("#marked");
    expect(flows[0]?.addsToCart).toBe(true);
  });
  test("ignores the product data heuristic without product data or with several candidates", () => {
    expect(
      new HeuristicDiscoverer().discover([page({ forms: [variantForm("Jetzt kaufen")] })]),
    ).toEqual([]);
    expect(
      new HeuristicDiscoverer().discover([
        page({
          productData: true,
          forms: [variantForm("Jetzt kaufen"), variantForm("Jetzt bestellen", "/other")],
        }),
      ]),
    ).toEqual([]);
  });
});
