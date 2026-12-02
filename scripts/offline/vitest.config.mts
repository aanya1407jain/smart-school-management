import base from "../../vitest.config.mts";

// Same setup as the Convex unit tests, but runs only the offline snapshot generator.
export default { ...base, test: { ...base.test, include: ["scripts/offline/snapshot.test.ts"] } };
