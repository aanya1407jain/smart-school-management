/**
 * Teacher check-in — browser helpers: one location reading, selfie compression
 * (~50 KB JPEG) and the offline queue. Shared by the screens and the live hooks.
 */
import { CHECK_IN_UI } from "./contract";

export type LocationReading = { latitude: number; longitude: number; accuracyM: number };
export type LocationError = "unsupported" | "denied" | "unavailable" | "timeout";

/** One fresh, high-accuracy reading. Rejects with a LocationError string. */
export function readLocation(timeoutMs = 15_000): Promise<LocationReading> {
  return new Promise((resolve, reject) => {
    if (typeof navigator === "undefined" || !navigator.geolocation) return reject("unsupported" satisfies LocationError);
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ latitude: p.coords.latitude, longitude: p.coords.longitude, accuracyM: p.coords.accuracy }),
      (e) => reject((e.code === e.PERMISSION_DENIED ? "denied" : e.code === e.TIMEOUT ? "timeout" : "unavailable") satisfies LocationError),
      { enableHighAccuracy: true, timeout: timeoutMs, maximumAge: 0 },
    );
  });
}

/**
 * Shrink a camera frame (a <video>, image or canvas) to a small JPEG:
 * longest side 480 px, quality lowered until it is about 50 KB.
 */
export async function compressSelfie(source: CanvasImageSource & { videoWidth?: number; videoHeight?: number; width?: number | SVGAnimatedLength; height?: number | SVGAnimatedLength }): Promise<Blob> {
  const w0 = source.videoWidth || (typeof source.width === "number" ? source.width : 0);
  const h0 = source.videoHeight || (typeof source.height === "number" ? source.height : 0);
  if (!w0 || !h0) throw new Error("The camera is not ready yet.");
  const scale = Math.min(1, CHECK_IN_UI.selfieMaxSide / Math.max(w0, h0));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(w0 * scale);
  canvas.height = Math.round(h0 * scale);
  canvas.getContext("2d")!.drawImage(source, 0, 0, canvas.width, canvas.height);
  let quality = 0.7;
  let blob = await toJpeg(canvas, quality);
  while (blob.size > CHECK_IN_UI.selfieTargetBytes && quality > 0.3) {
    quality -= 0.1;
    blob = await toJpeg(canvas, quality);
  }
  return blob;
}

const toJpeg = (c: HTMLCanvasElement, q: number) =>
  new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("Could not encode the photo."))), "image/jpeg", q));

// ------------------------------------------------------------ offline queue

/** The phone's time zone when "Check in" is pressed (the server flags one that is not the school's). */
export type DeviceRegion = { timeZone?: string; utcOffsetMin: number };
export function deviceRegion(at = new Date()): DeviceRegion {
  let timeZone: string | undefined;
  try { timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || undefined; } catch { /* very old browser */ }
  return { ...(timeZone ? { timeZone } : {}), utcOffsetMin: -at.getTimezoneOffset() };
}

/** A check-in captured while offline, waiting to be sent (one per device). */
export type QueuedCheckIn = {
  location: LocationReading | null;
  capturedAt: number;
  selfieDataUrl: string | null;
  /** Missing on check-ins queued by an older version of the app. */
  device?: DeviceRegion;
};
const KEY = "atrium.checkin.queue.v1";

export function loadQueued(): QueuedCheckIn | null {
  try {
    const raw = typeof localStorage !== "undefined" ? localStorage.getItem(KEY) : null;
    return raw ? (JSON.parse(raw) as QueuedCheckIn) : null;
  } catch {
    return null;
  }
}
export function saveQueued(q: QueuedCheckIn) {
  localStorage.setItem(KEY, JSON.stringify(q));
}
export function clearQueued() {
  localStorage.removeItem(KEY);
}

export const blobToDataUrl = (b: Blob) =>
  new Promise<string>((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result as string);
    r.onerror = () => rej(r.error);
    r.readAsDataURL(b);
  });
/** Decode a saved data: URL without fetch() (the CSP's connect-src does not allow data:). */
export const dataUrlToBlob = async (u: string) => {
  const [head, b64] = u.split(",", 2);
  const type = /data:([^;]+)/.exec(head)?.[1] ?? "image/jpeg";
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type });
};

/** True when the error looks like "no network" rather than a server refusal. */
export function isNetworkError(e: unknown) {
  if (typeof navigator !== "undefined" && navigator.onLine === false) return true;
  const msg = e instanceof Error ? e.message : String(e);
  return /network|fetch|connection|websocket|offline/i.test(msg) && !/ConvexError/.test(msg);
}
