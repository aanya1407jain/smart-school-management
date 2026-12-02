/**
 * Offline demo build: seeds the demo school with the REAL backend code
 * (convex-test, in memory) and writes every document to public/offline-db.json
 * in creation order. The browser reloads it into convex-test (src/lib/services/
 * offline-backend), so ids come out identical. Run: bun run offline:snapshot
 */
import { writeFileSync } from "node:fs";
import { convexTest } from "convex-test";
import { test } from "vitest";
import { internal } from "../../convex/_generated/api";
import schema from "../../convex/schema";

const modules = import.meta.glob("../../convex/**/*.ts");

test("offline demo snapshot", async () => {
  process.env.ALLOW_DEMO_SEED = "true";
  const t = convexTest(schema, modules);
  await t.action(internal.seed.demo, {});
  const docs = await t.run(async (ctx) => {
    const all: Record<string, unknown>[] = [];
    for (const table of Object.keys(schema.tables)) all.push(...(await ctx.db.query(table as never).collect()));
    return all;
  });
  const counter = (id: string) => Number(/^\d+/.exec(id)![0]);
  docs.sort((a, b) => counter(a._id as string) - counter(b._id as string));
  writeFileSync("public/offline-db.json", JSON.stringify({ createdAt: new Date().toISOString(), docs }));
  console.log(`offline snapshot: ${docs.length} documents`);
}, 600_000);
