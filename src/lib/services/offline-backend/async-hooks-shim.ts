/**
 * Offline demo build: a minimal `node:async_hooks` AsyncLocalStorage for
 * convex-test running in the offline backend worker (worker.ts). The browser
 * has no async context tracking, so the store is a plain value set for the
 * duration of `run` (until its promise settles). That is correct as long as
 * calls do not overlap, which the worker guarantees by running one request
 * at a time. Only ever bundled into that worker.
 */
export class AsyncLocalStorage<T> {
  private store: T | undefined = undefined;

  getStore(): T | undefined {
    return this.store;
  }

  run<R>(store: T | undefined, fn: (...args: unknown[]) => R, ...args: unknown[]): R {
    const prev = this.store;
    this.store = store;
    let result: R;
    try {
      result = fn(...args);
    } catch (e) {
      this.store = prev;
      throw e;
    }
    if (result && typeof (result as { then?: unknown }).then === "function") {
      return Promise.resolve(result).finally(() => { this.store = prev; }) as R;
    }
    this.store = prev;
    return result;
  }

  exit<R>(fn: (...args: unknown[]) => R, ...args: unknown[]): R {
    return this.run(undefined, fn, ...args);
  }

  enterWith(store: T) {
    this.store = store;
  }

  disable() {
    this.store = undefined;
  }
}

export default { AsyncLocalStorage };
