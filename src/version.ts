import pkg from "../package.json" with { type: "json" };

export const VERSION: string = pkg.version;
export const USER_AGENT_TAG = `Sitetrail/${VERSION} (+https://github.com/ndsx-fr/sitetrail)`;
