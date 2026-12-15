import type { PageSnapshot } from "../core/types";

const REFERENCE_YEAR = 2026;
const ISO_DATE = /\b\d{4}-\d{2}-\d{2}\b/;
const SLASH_DATE = /\b\d{1,2}\/\d{1,2}\/\d{4}\b/;
const WORD_SEPARATOR = /[^\p{L}\p{M}]+/u;
const CALENDAR_ROLES = new Set(["button", "gridcell", "generic"]);
const CALENDAR_MIN_DATES = 14;

/** The locale Intl will actually use for `lang`: "en" when empty, malformed or unsupported. */
function resolveLocale(lang: string): string {
  if (!lang) return "en";
  try {
    return Intl.DateTimeFormat.supportedLocalesOf(lang)[0] ?? "en";
  } catch (error) {
    if (error instanceof RangeError) return "en";
    throw error;
  }
}

/** Month names of `lang` (long and short forms) plus English, lowercased. Sites often mix. */
export function monthNames(lang: string): string[] {
  const names = new Set<string>();
  for (const locale of new Set([resolveLocale(lang), "en"])) {
    for (const style of ["long", "short"] as const) {
      const formatter = new Intl.DateTimeFormat(locale, { month: style, timeZone: "UTC" });
      for (let month = 0; month < 12; month++) {
        const label = formatter.format(new Date(Date.UTC(REFERENCE_YEAR, month, 1)));
        let name = label.normalize("NFC").trim();
        if (style === "short") name = name.replace(/\.$/, "");
        if (name) names.add(name.toLocaleLowerCase(locale));
      }
    }
  }
  return [...names];
}

interface DateContext {
  locale: string;
  months: ReadonlySet<string>;
}

function dateContext(lang: string): DateContext {
  return { locale: resolveLocale(lang), months: new Set(monthNames(lang)) };
}

function hasDate(label: string, context: DateContext): boolean {
  if (ISO_DATE.test(label) || SLASH_DATE.test(label)) return true;
  const hasDay = (label.match(/\d+/g) ?? []).some((digits) => {
    const day = Number(digits);
    return digits.length <= 2 && day >= 1 && day <= 31;
  });
  if (!hasDay) return false;
  const words = label
    .toLocaleLowerCase(context.locale)
    .split(WORD_SEPARATOR)
    .filter(Boolean)
    .join(" ");
  const haystack = ` ${words} `;
  for (const month of context.months) {
    if (haystack.includes(` ${month} `)) return true;
  }
  return false;
}

/** A date-bearing control label: "15 dezembro de 2026 : ocupado", "Dezember 3", "2026-12-15". */
export function isDateLabel(label: string, lang: string): boolean {
  return hasDate(label, dateContext(lang));
}

/** A booking calendar: at least 14 visible buttons or cells whose label is a date. */
export function hasCalendar(page: PageSnapshot): boolean {
  const context = dateContext(page.lang);
  let dates = 0;
  for (const el of page.elements) {
    if (!el.visible || !CALENDAR_ROLES.has(el.role)) continue;
    if (!hasDate(el.name || el.text, context)) continue;
    dates += 1;
    if (dates >= CALENDAR_MIN_DATES) return true;
  }
  return false;
}
