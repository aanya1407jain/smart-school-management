/**
 * Offline demo build: the school backend, running in the browser.
 *
 * convex-test executes the REAL Convex functions (convex/*) against an
 * in-memory database loaded from public/offline-db.json — the demo school as
 * seeded by convex/seed.ts at build time (scripts/offline/snapshot.test.ts).
 * It runs in a worker so convex-test's patched globals never touch the page,
 * and handles one request at a time (see async-hooks-shim.ts).
 *
 * Protocol (client.ts): init → identify(loginId) → call(kind, name, args).
 * Data lives in memory: a reload starts again from the snapshot.
 */
import "./worker-env";
import { convexTest } from "./vendor/convex-test/index.js";
import { makeFunctionReference } from "convex/server";
import schema from "@convex/schema";
import { OFFLINE_MODULES } from "./modules.generated";

type Msg =
  | { id: number; type: "init"; snapshotUrl: string }
  | { id: number; type: "identify"; loginId: string | null }
  | { id: number; type: "call"; kind: "query" | "mutation" | "action"; name: string; args: Record<string, unknown> };

type Doc = Record<string, unknown> & { _id: string; _creationTime: number };

const t = convexTest(schema, OFFLINE_MODULES);
type Accessor = Pick<typeof t, "query" | "mutation" | "action">;
let asUser: Accessor | null = null;

// ---------------------------------------------------------------- persistence
// Changes survive reloads (offline navigation is often a full page load): after every
// mutation/action the database is saved to IndexedDB, keyed to the snapshot it grew from.
const IDB_NAME = "atrium-offline-backend";
function idb<T>(mode: IDBTransactionMode, fn: (store: IDBObjectStore) => IDBRequest): Promise<T | undefined> {
  return new Promise((resolve) => {
    const open = indexedDB.open(IDB_NAME, 1);
    open.onupgradeneeded = () => open.result.createObjectStore("db");
    open.onerror = () => resolve(undefined);
    open.onsuccess = () => {
      const tx = open.result.transaction("db", mode);
      tx.oncomplete = tx.onabort = () => open.result.close(); // never block a reset (deleteDatabase)
      const req = fn(tx.objectStore("db"));
      req.onsuccess = () => resolve(req.result as T);
      req.onerror = () => resolve(undefined);
    };
  });
}
let snapshotVersion = "";

async function dump(): Promise<Doc[]> {
  const docs = await t.run(async (ctx) => {
    const all: Doc[] = [];
    for (const table of Object.keys(schema.tables)) all.push(...((await ctx.db.query(table as never).collect()) as Doc[]));
    return all;
  });
  return docs.sort((a, b) => counterOf(a._id) - counterOf(b._id));
}
async function persist() {
  const docs = await dump();
  await idb("readwrite", (s) => s.put({ version: snapshotVersion, docs }, "state"));
}

const counterOf = (id: string) => Number(/^\d+/.exec(id)![0]);

/**
 * Load documents keeping their ids: convex-test numbers ids sequentially, so inserting
 * in id order reproduces them; ids freed by deletions are skipped with a throwaway insert.
 */
async function restore(docs: Doc[]) {
  await t.run(async (ctx) => {
    let next = 10000; // convex-test's first id number
    for (const { _id, _creationTime, ...fields } of docs) {
      void _creationTime;
      for (; next < counterOf(_id); next++) await ctx.db.delete(await ctx.db.insert("users", {}));
      const table = _id.replace(/^\d+/, "");
      const id = await ctx.db.insert(table as never, fields as never);
      if (id !== _id) throw new Error(`Offline demo data is out of order at ${_id} (got ${id}).`);
      next++;
    }
  });
}

async function init(snapshotUrl: string) {
  const res = await fetch(snapshotUrl);
  if (!res.ok) throw new Error(`Could not load the offline demo data (${res.status}).`);
  const snapshot = (await res.json()) as { createdAt: string; docs: Doc[] };
  snapshotVersion = snapshot.createdAt;
  const saved = await idb<{ version: string; docs: Doc[] }>("readonly", (s) => s.get("state"));
  const docs = saved?.version === snapshotVersion ? saved.docs : snapshot.docs;
  await restore(docs);
  return { documents: docs.length, resumed: docs !== snapshot.docs };
}

/** Act as the demo account with this Login ID (null: signed out). */
async function identify(loginId: string | null) {
  if (!loginId) { asUser = null; return { userId: null }; }
  const key = loginId.trim().toUpperCase();
  const session = await t.run(async (ctx) => {
    const m = (await ctx.db.query("schoolMemberships").collect()).find((x) => x.loginId?.toUpperCase() === key && x.status === "active");
    if (!m?.userId) return null;
    const sessionId = await ctx.db.insert("authSessions", { userId: m.userId, expirationTime: Date.now() + 365 * 24 * 3600 * 1000 });
    return { userId: m.userId as string, sessionId: sessionId as string };
  });
  if (!session) throw new Error(`No demo account for ${loginId}.`);
  asUser = t.withIdentity({ subject: `${session.userId}|${session.sessionId}` });
  return { userId: session.userId };
}

async function call(kind: "query" | "mutation" | "action", name: string, args: Record<string, unknown>) {
  // Any function by name: the page's client already typed the call.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const who = (asUser ?? t) as any;
  const ref = makeFunctionReference(name);
  if (kind === "query") return await who.query(ref, args);
  const result = kind === "mutation" ? await who.mutation(ref, args) : await who.action(ref, args);
  await persist();
  return result;
}

function serializeError(e: unknown) {
  const err = e as { message?: string; data?: unknown; name?: string };
  return { message: err?.message ?? String(e), data: err?.data, isConvexError: err?.name === "ConvexError" || err?.data !== undefined };
}

// One request at a time, in arrival order.
let queue: Promise<unknown> = Promise.resolve();
self.onmessage = (event: MessageEvent<Msg>) => {
  const msg = event.data;
  queue = queue.then(async () => {
    try {
      const value =
        msg.type === "init" ? await init(msg.snapshotUrl)
        : msg.type === "identify" ? await identify(msg.loginId)
        : await call(msg.kind, msg.name, msg.args);
      self.postMessage({ id: msg.id, ok: true, value });
    } catch (e) {
      self.postMessage({ id: msg.id, ok: false, error: serializeError(e) });
    }
  });
};
