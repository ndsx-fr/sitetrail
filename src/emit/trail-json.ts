import type { Emitter } from "./emitter";

export const trailJsonEmitter: Emitter = {
  name: "trail.json",
  render: (trail) => [{ path: "trail.json", content: `${JSON.stringify(trail, null, 2)}\n` }],
};
