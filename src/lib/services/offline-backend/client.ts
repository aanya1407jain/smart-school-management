/**
 * Offline demo build: a ConvexReactClient whose "deployment" is the backend
 * worker (worker.ts) instead of a server. Queries are cached per (function,
 * args) and re-run after every mutation or action, which is how the real
 * client behaves (results reflect a mutation before its promise resolves).
 * It never opens a network connection.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { ConvexReactClient } from "convex/react";
import { getFunctionName } from "convex/server";
import { ConvexError } from "convex/values";

type Entry = { name: string; args: Record<string, unknown>; ready: boolean; value?: unknown; error?: unknown; json?: string; listeners: Set<() => void> };
type WorkerError = { message: string; data?: unknown; isConvexError: boolean };

function toError(e: WorkerError) {
  return e.isConvexError && e.data !== undefined ? new ConvexError(e.data as never) : new Error(e.message);
}

export class OfflineConvexClient extends ConvexReactClient {
  /** Null during server rendering (no workers there): queries then stay loading. */
  private worker: Worker | null;
  private seq = 0;
  private pending = new Map<number, { resolve: (v: unknown) => void; reject: (e: unknown) => void }>();
  private entries = new Map<string, Entry>();
  /** Every request waits for the data to load and the current identity to be set. */
  private ready: Promise<unknown>;

  constructor() {
    super("https://offline.invalid", { skipConvexDeploymentUrlCheck: true, unsavedChangesWarning: false });
    this.worker = typeof Worker === "undefined" ? null : new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
    if (this.worker) this.worker.onmessage = (e: MessageEvent<{ id: number; ok: boolean; value?: unknown; error?: WorkerError }>) => {
      const p = this.pending.get(e.data.id);
      if (!p) return;
      this.pending.delete(e.data.id);
      if (e.data.ok) p.resolve(e.data.value);
      else p.reject(toError(e.data.error!));
    };
    this.ready = this.send({ type: "init", snapshotUrl: "/offline-db.json" });
  }

  private send(msg: Record<string, unknown>): Promise<any> {
    const id = ++this.seq;
    return new Promise((resolve, reject) => {
      if (!this.worker) return; // server rendering: never settles
      this.pending.set(id, { resolve, reject });
      this.worker.postMessage({ ...msg, id });
    });
  }

  /** Act as this demo account (null when signed out); every open query re-runs. */
  setPersona(loginId: string | null): Promise<void> {
    this.ready = this.ready.catch(() => {}).then(() => this.send({ type: "identify", loginId }));
    return this.ready.then(() => this.refreshAll());
  }

  private async refresh(key: string) {
    const e = this.entries.get(key);
    if (!e) return;
    let value: unknown, error: unknown, json: string;
    try {
      await this.ready;
      value = await this.send({ type: "call", kind: "query", name: e.name, args: e.args });
      json = JSON.stringify(value) ?? "undefined";
    } catch (err) {
      error = err;
      json = `error:${(err as Error).message}`;
    }
    if (e.ready && e.json === json) return;
    Object.assign(e, { ready: true, value, error, json });
    e.listeners.forEach((l) => l());
  }

  private async refreshAll() {
    await Promise.all([...this.entries.keys()].map((k) => this.refresh(k)));
  }

  override watchQuery(query: any, ...argsAndOptions: any[]): any {
    const name = getFunctionName(query);
    const args = (argsAndOptions[0] ?? {}) as Record<string, unknown>;
    const key = `${name}:${JSON.stringify(args)}`;
    return {
      onUpdate: (callback: () => void) => {
        let e = this.entries.get(key);
        if (!e) {
          e = { name, args, ready: false, listeners: new Set() };
          this.entries.set(key, e);
          void this.refresh(key);
        }
        e.listeners.add(callback);
        return () => {
          e.listeners.delete(callback);
          if (e.listeners.size === 0) this.entries.delete(key);
        };
      },
      localQueryResult: () => {
        const e = this.entries.get(key);
        if (!e?.ready) return undefined;
        if (e.error) throw e.error;
        return e.value;
      },
      localQueryLogs: () => undefined,
      journal: () => undefined,
    };
  }

  private async run(kind: "mutation" | "action", fn: any, args: any) {
    await this.ready;
    const value = await this.send({ type: "call", kind, name: getFunctionName(fn), args: args ?? {} });
    await this.refreshAll();
    return value;
  }

  override mutation(mutation: any, ...argsAndOptions: any[]): any {
    return this.run("mutation", mutation, argsAndOptions[0]);
  }

  override action(action: any, ...args: any[]): any {
    return this.run("action", action, args[0]);
  }

  override async query(query: any, ...args: any[]): Promise<any> {
    await this.ready;
    return await this.send({ type: "call", kind: "query", name: getFunctionName(query), args: args[0] ?? {} });
  }
}
