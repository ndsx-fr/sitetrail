import type { Flow } from "./types";

/**
 * The pages an agent actually uses: the home page and the start page of every flow.
 * The visual lens covers exactly these, whatever the engine, so scores stay comparable.
 */
export function keyPageUrls(home: string, flows: readonly Pick<Flow, "startUrl">[]): string[] {
  return [...new Set([home, ...flows.map((f) => f.startUrl)])];
}
