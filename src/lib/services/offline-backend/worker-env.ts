// Offline backend worker: Convex code reads `process.env`, which a browser worker does not define.
const g = globalThis as unknown as { process?: { env: Record<string, string | undefined> } };
g.process ??= { env: {} };
g.process.env ??= {};
export {};
