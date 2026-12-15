import { describe, expect, test } from "bun:test";
import { DEFAULT_DETECTORS } from "../../src/score/registry";
import { element, field, form, page } from "../helpers/factories";

const rulesFor = (snapshot: ReturnType<typeof page>) =>
  DEFAULT_DETECTORS.flatMap((d) => d.detect(snapshot))
    .map((f) => f.rule)
    .sort();

describe("detectors", () => {
  test("a clean page has no findings", () => {
    expect(rulesFor(page({ elements: [element()] }))).toEqual([]);
  });

  test("structural rules", () => {
    expect(
      rulesFor(
        page({
          elements: [element({ name: "", text: "", rect: { x: 0, y: 0, width: 40, height: 40 } })],
        }),
      ),
    ).toEqual(["unnamed-control"]);
    expect(rulesFor(page({ forms: [form({ fields: [field({ name: "" })] })] }))).toEqual([
      "unlabeled-field",
    ]);
    expect(rulesFor(page({ forms: [form({ fields: [field()], submit: null })] }))).toEqual([
      "form-without-submit",
    ]);
    expect(
      rulesFor(
        page({ elements: [element({ role: "generic", tag: "div", nonSemanticClickable: true })] }),
      ),
    ).toEqual(["non-semantic-clickable"]);
    expect(rulesFor(page({ title: "", lang: "" }))).toEqual(["missing-lang", "missing-page-title"]);
  });

  test("visual rules", () => {
    expect(rulesFor(page({ elements: [element({ text: "", name: "Cart" })] }))).toEqual([
      "icon-only-control",
    ]);
    expect(
      rulesFor(page({ elements: [element({ rect: { x: 0, y: 0, width: 12, height: 12 } })] })),
    ).toEqual(["tiny-target"]);
    expect(
      rulesFor(page({ elements: [element({ rect: { x: 0, y: 0, width: 80, height: 20 } })] })),
    ).toEqual([]);
    expect(rulesFor(page({ elements: [element({ occluded: true })] }))).toEqual([
      "occluded-target",
    ]);
    expect(rulesFor(page({ captcha: true }))).toEqual(["captcha"]);
    expect(rulesFor(page({ hoverOnlyMenus: [".menu:hover .sub"] }))).toEqual(["hover-only-menu"]);
    expect(
      rulesFor(
        page({
          elements: [
            element({ formIndex: 0, role: "textbox", nameSource: "placeholder", text: "" }),
          ],
        }),
      ),
    ).toEqual(["placeholder-only-label"]);
  });

  test("personal-data fields without autocomplete are flagged", () => {
    const rulesForField = (over: Parameters<typeof field>[0]) =>
      rulesFor(page({ forms: [form({ fields: [field(over)] })] }));

    expect(rulesForField({ type: "email", name: "Email", fieldName: "email" })).toEqual([
      "missing-autocomplete",
    ]);
    expect(rulesForField({ type: "tel", name: "Téléphone", fieldName: "tel" })).toEqual([
      "missing-autocomplete",
    ]);
    expect(rulesForField({ name: "Prénom", fieldName: "prenom" })).toEqual([
      "missing-autocomplete",
    ]);
    expect(rulesForField({ name: "Code postal", fieldName: "zip" })).toEqual([
      "missing-autocomplete",
    ]);
    expect(rulesForField({ type: "email", autocomplete: "email" })).toEqual([]);
    expect(rulesForField({ type: "email", autocomplete: "shipping email" })).toEqual([]);
    expect(rulesForField({ name: "Company", fieldName: "company", autocomplete: "off" })).toEqual([
      "missing-autocomplete",
    ]);
  });

  test("search, hidden, checkbox and unrelated fields are not flagged", () => {
    const rulesForField = (over: Parameters<typeof field>[0]) =>
      rulesFor(page({ forms: [form({ fields: [field(over)] })] }));

    expect(
      rulesForField({ type: "search", role: "searchbox", name: "Search", fieldName: "q" }),
    ).toEqual([]);
    expect(rulesForField({ type: "hidden", name: "Email", fieldName: "email" })).toEqual([]);
    expect(
      rulesForField({ type: "checkbox", name: "Email me offers", fieldName: "email" }),
    ).toEqual([]);
    expect(rulesForField({ name: "Message", fieldName: "message" })).toEqual([]);
  });

  test("password fields suggest both new-password and current-password", () => {
    const [finding] = DEFAULT_DETECTORS.flatMap((d) =>
      d.detect(
        page({
          forms: [
            form({ fields: [field({ type: "password", name: "Password", fieldName: "pwd" })] }),
          ],
        }),
      ),
    );
    expect(finding?.rule).toBe("missing-autocomplete");
    expect(finding?.fix).toContain('autocomplete="new-password"');
    expect(finding?.fix).toContain('autocomplete="current-password"');
  });

  test("an undismissable consent banner is more severe", () => {
    const [dismissed] = DEFAULT_DETECTORS.flatMap((d) =>
      d.detect(page({ consent: { found: true, dismissed: true, text: "" } })),
    );
    const [stuck] = DEFAULT_DETECTORS.flatMap((d) =>
      d.detect(page({ consent: { found: true, dismissed: false, text: "" } })),
    );
    expect(dismissed?.severity).toBe("minor");
    expect(stuck?.severity).toBe("major");
  });

  test("each detector declares the lens of its findings", () => {
    const snapshot = page({
      title: "",
      lang: "",
      captcha: true,
      hoverOnlyMenus: [".m:hover .s"],
      consent: { found: true, dismissed: true, text: "" },
      forms: [form({ fields: [field({ name: "" })], submit: null })],
      elements: [
        element({
          name: "",
          text: "",
          occluded: true,
          rect: { x: 0, y: 0, width: 10, height: 10 },
        }),
        element({ role: "generic", tag: "div", nonSemanticClickable: true }),
        element({ formIndex: 0, role: "textbox", nameSource: "placeholder", text: "" }),
      ],
    });
    for (const detector of DEFAULT_DETECTORS) {
      for (const finding of detector.detect(snapshot)) expect(finding.lens).toBe(detector.lens);
    }
  });

  test("hidden elements are ignored", () => {
    expect(rulesFor(page({ elements: [element({ visible: false, name: "", text: "" })] }))).toEqual(
      [],
    );
  });
});
