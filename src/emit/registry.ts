import { agentsMdEmitter } from "./agents-md";
import type { Emitter } from "./emitter";
import { playwrightSpecEmitter } from "./playwright-spec";
import { reportEmitter } from "./report-html";
import { skillEmitter } from "./skill-md";
import { trailJsonEmitter } from "./trail-json";

export const DEFAULT_EMITTERS: readonly Emitter[] = [
  trailJsonEmitter,
  reportEmitter,
  skillEmitter,
  agentsMdEmitter,
  playwrightSpecEmitter,
];
