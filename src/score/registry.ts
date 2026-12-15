import type { Detector } from "./detector";
import * as crawl from "./detectors/crawl";
import * as structural from "./detectors/structural";
import * as visual from "./detectors/visual";

/** Add a detector by adding a file and one entry here. */
export const DEFAULT_DETECTORS: readonly Detector[] = [
  structural.unnamedControl,
  structural.unlabeledField,
  structural.placeholderOnlyField,
  structural.missingAutocomplete,
  structural.nonSemanticClickable,
  structural.formWithoutSubmit,
  structural.missingTitle,
  structural.missingLang,
  crawl.jsOnlyLinks,
  crawl.brokenLink,
  crawl.orphanPage,
  crawl.deepPage,
  crawl.missingProductData,
  visual.iconOnlyControl,
  visual.tinyTarget,
  visual.occludedTarget,
  visual.hoverOnlyMenu,
  visual.captcha,
  visual.consentWall,
];
