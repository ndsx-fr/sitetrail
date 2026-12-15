import type { FindingDraft } from "../../core/types";
import type { Detector } from "../detector";

/** Icon targets need 24px; text targets are flagged only below 16px. */
const MIN_TARGET = 24;
const MIN_TINY = 16;

export const iconOnlyControl: Detector = {
  rule: "icon-only-control",
  lens: "visual",
  detect: (page) =>
    page.elements
      .filter(
        (el) => el.visible && (el.role === "button" || el.role === "link") && el.name && !el.text,
      )
      .map<FindingDraft>((el) => ({
        rule: "icon-only-control",
        lens: "visual",
        severity: "major",
        title: `"${el.name}" is an icon with no visible text`,
        fix: "Show a short text label next to the icon. Pixel agents only see what is on screen.",
        target: { role: el.role, name: el.name, text: el.text, css: el.css },
        rect: el.rect,
      })),
};

export const tinyTarget: Detector = {
  rule: "tiny-target",
  lens: "visual",
  detect: (page) =>
    page.elements
      .filter(
        (el) =>
          el.visible &&
          ["button", "checkbox", "radio", "switch", "link"].includes(el.role) &&
          (el.rect.width < MIN_TINY ||
            el.rect.height < MIN_TINY ||
            (!el.text && (el.rect.width < MIN_TARGET || el.rect.height < MIN_TARGET))),
      )
      .map<FindingDraft>((el) => ({
        rule: "tiny-target",
        lens: "visual",
        severity: "minor",
        title: `"${el.name || el.role}" is smaller than ${MIN_TARGET}×${MIN_TARGET}px`,
        fix: `Make the clickable area at least ${MIN_TARGET}×${MIN_TARGET}px (padding counts).`,
        target: { role: el.role, name: el.name, text: el.text, css: el.css },
        rect: el.rect,
      })),
};

export const occludedTarget: Detector = {
  rule: "occluded-target",
  lens: "visual",
  detect: (page) =>
    page.elements
      .filter((el) => el.visible && el.occluded && el.role !== "generic")
      .map<FindingDraft>((el) => ({
        rule: "occluded-target",
        lens: "visual",
        severity: "critical",
        title: `"${el.name || el.role}" is covered by another element`,
        fix: "Remove or move the overlay (chat widget, sticky banner, invisible layer) covering it.",
        target: { role: el.role, name: el.name, text: el.text, css: el.css },
        rect: el.rect,
      })),
};

export const hoverOnlyMenu: Detector = {
  rule: "hover-only-menu",
  lens: "visual",
  detect: (page) =>
    page.hoverOnlyMenus.map<FindingDraft>((selector) => ({
      rule: "hover-only-menu",
      lens: "visual",
      severity: "major",
      title: "Menu links only appear on mouse hover",
      fix: "Open submenus on click too, and keep key pages reachable from visible links.",
      target: { role: "menu", name: "", text: "", css: selector },
      rect: null,
    })),
};

export const captcha: Detector = {
  rule: "captcha",
  lens: "visual",
  detect: (page) =>
    page.captcha
      ? [
          {
            rule: "captcha",
            lens: "visual",
            severity: "critical",
            title: "A CAPTCHA blocks agents on this page",
            fix: "Use invisible bot protection (honeypot, rate limiting) on key forms, or offer an agent-friendly path.",
            target: null,
            rect: null,
          },
        ]
      : [],
};

export const consentWall: Detector = {
  rule: "consent-wall",
  lens: "visual",
  detect: (page) =>
    page.consent.found
      ? [
          {
            rule: "consent-wall",
            lens: "visual",
            severity: page.consent.dismissed ? "minor" : "major",
            title: page.consent.dismissed
              ? "A cookie banner covers the page until dismissed"
              : "A cookie banner covers the page and could not be dismissed",
            fix: 'Keep the banner small and non-blocking, with clear "Accept" and "Reject" buttons.',
            target: null,
            rect: null,
          },
        ]
      : [],
};
