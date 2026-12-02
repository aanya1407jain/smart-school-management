"use client";
/**
 * Offline demo build only (NEXT_PUBLIC_OFFLINE_DEMO=1): registers the service
 * worker (public/sw.js) and downloads every demo page once, so the app keeps
 * working on a phone with no network. Shows a small progress pill meanwhile.
 */
import { useEffect, useState } from "react";
import { CheckCircle2, CloudDownload, WifiOff } from "lucide-react";
import { isOfflineDemo } from "@/lib/convex/config";
import { STORAGE_NAMESPACE } from "@/lib/constants/product";

/** Per build: a new deploy is downloaded again at once (the old marker no longer matches). */
const LAST_DOWNLOAD_KEY = `${STORAGE_NAMESPACE}-offline-downloaded-at-${process.env.NEXT_PUBLIC_OFFLINE_BUILD ?? "dev"}`;
/** Re-download when online after this long, to pick up a redeploy. */
const REFRESH_MS = 6 * 60 * 60 * 1000;

type State =
  | { kind: "idle" }
  | { kind: "downloading"; done: number; total: number }
  | { kind: "ready"; failed: number }
  | { kind: "error" };

function lastDownload(): number {
  try { return Number(window.localStorage.getItem(LAST_DOWNLOAD_KEY) ?? 0); } catch { return 0; }
}

export function OfflineDemo() {
  const [state, setState] = useState<State>({ kind: "idle" });
  const [online, setOnline] = useState(true);

  useEffect(() => {
    if (!isOfflineDemo || !("serviceWorker" in navigator)) return;
    setOnline(navigator.onLine);
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);

    const onMessage = (e: MessageEvent) => {
      const d = e.data;
      if (d?.type === "offline-progress") setState({ kind: "downloading", done: d.done, total: d.total });
      else if (d?.type === "offline-done") {
        try { window.localStorage.setItem(LAST_DOWNLOAD_KEY, String(Date.now())); } catch { /* storage unavailable */ }
        setState({ kind: "ready", failed: d.failed });
        setTimeout(() => setState({ kind: "idle" }), 5000);
      } else if (d?.type === "offline-error") setState({ kind: "error" });
    };
    navigator.serviceWorker.addEventListener("message", onMessage);

    void navigator.serviceWorker.register("/sw.js").then(async () => {
      const reg = await navigator.serviceWorker.ready;
      if (navigator.onLine && Date.now() - lastDownload() > REFRESH_MS) {
        setState({ kind: "downloading", done: 0, total: 0 });
        reg.active?.postMessage({ type: "precache" });
      }
    });

    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
      navigator.serviceWorker.removeEventListener("message", onMessage);
    };
  }, []);

  if (!isOfflineDemo) return null;
  const pill = "fixed left-1/2 top-[max(10px,env(safe-area-inset-top))] z-[100] flex -translate-x-1/2 items-center gap-2 rounded-full bg-ink px-3.5 py-1.5 text-[12.5px] font-medium text-white shadow-card";

  if (state.kind === "downloading") {
    const pct = state.total ? Math.round((state.done / state.total) * 100) : 0;
    return <div role="status" className={pill}><CloudDownload className="h-4 w-4" aria-hidden />Saving for offline… {pct}%</div>;
  }
  if (state.kind === "ready") {
    return <div role="status" className={pill}><CheckCircle2 className="h-4 w-4 text-marigold" aria-hidden />Ready to use offline{state.failed ? ` (${state.failed} pages skipped)` : ""}</div>;
  }
  if (state.kind === "error") return <div role="status" className={pill}>Offline download failed. Reload to retry.</div>;
  if (!online) return <div role="status" className={pill}><WifiOff className="h-4 w-4" aria-hidden />Offline mode</div>;
  return null;
}
