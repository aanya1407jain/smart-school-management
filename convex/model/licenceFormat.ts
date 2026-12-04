/**
 * Self-hosted licence file format. Dependency-free (shared by the Convex
 * functions, the signing script and tests).
 *
 *   ATRIUM-LICENCE-1.<payload>.<signature>
 *
 * payload   = base64url(JSON LicencePayload)
 * signature = base64url(ECDSA P-256 / SHA-256 signature over the ASCII bytes
 *             "ATRIUM-LICENCE-1.<payload>")
 *
 * The provider keeps the private key (scripts/licence/keygen.ts, sign.ts). A
 * self-hosted deployment holds only the public key (env LICENCE_PUBLIC_KEY,
 * base64 SPKI), so a school can verify a licence but never create one.
 */
import { MODULE_KEYS } from "../core/modules";

export const LICENCE_PREFIX = "ATRIUM-LICENCE-1";

export type LicencePayload = {
  v: 1;
  licenceId: string;
  /** School name the licence is issued to (shown in the app). */
  holder: string;
  /** Optional: only valid for the school with this sign-in code / number prefix. */
  schoolCode?: string;
  /** ISO dates "YYYY-MM-DD". expiresAt null = no end date. Ends at the END of that day (IST). */
  issuedAt: string;
  expiresAt: string | null;
  modules: string[];
  /** Optional cap on active students (shown as a warning; null = unlimited). */
  maxStudents: number | null;
};

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

/** "2027-03-31" → the last millisecond of that day in IST. */
export function endOfIstDay(iso: string): number {
  return Date.parse(`${iso}T00:00:00Z`) - IST_OFFSET_MS + 24 * 60 * 60 * 1000 - 1;
}
export const startOfIstDay = (iso: string) => Date.parse(`${iso}T00:00:00Z`) - IST_OFFSET_MS;

export function base64UrlEncode(bytes: Uint8Array): string {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
export function base64UrlDecode(s: string): Uint8Array {
  if (!/^[A-Za-z0-9_-]*$/.test(s)) throw new Error("bad base64url");
  const b64 = s.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (s.length % 4)) % 4);
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
export const base64Decode = (s: string) => base64UrlDecode(s.trim().replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""));

/** Problems with a payload's shape, or [] when valid. */
export function payloadProblems(p: unknown): string[] {
  const problems: string[] = [];
  const o = p as Partial<LicencePayload> | null;
  if (!o || typeof o !== "object") return ["not an object"];
  if (o.v !== 1) problems.push("unsupported version");
  if (typeof o.licenceId !== "string" || !/^[A-Za-z0-9._-]{4,64}$/.test(o.licenceId)) problems.push("licenceId");
  if (typeof o.holder !== "string" || o.holder.trim().length < 2 || o.holder.length > 160) problems.push("holder");
  if (o.schoolCode !== undefined && (typeof o.schoolCode !== "string" || !/^[A-Z0-9]{1,10}$/.test(o.schoolCode))) problems.push("schoolCode");
  if (typeof o.issuedAt !== "string" || !ISO_DATE.test(o.issuedAt) || Number.isNaN(Date.parse(o.issuedAt))) problems.push("issuedAt");
  if (o.expiresAt !== null && (typeof o.expiresAt !== "string" || !ISO_DATE.test(o.expiresAt) || Number.isNaN(Date.parse(o.expiresAt)))) problems.push("expiresAt");
  if (typeof o.expiresAt === "string" && typeof o.issuedAt === "string" && o.expiresAt < o.issuedAt) problems.push("expiresAt before issuedAt");
  if (!Array.isArray(o.modules) || o.modules.length === 0 || o.modules.some((m) => !(MODULE_KEYS as readonly string[]).includes(m))) problems.push("modules");
  if (o.maxStudents !== null && (typeof o.maxStudents !== "number" || !Number.isInteger(o.maxStudents) || o.maxStudents < 1)) problems.push("maxStudents");
  return problems;
}

/** Split a licence text into the signed part, payload and signature (no verification). */
export function splitLicence(text: string): { signed: string; payload: LicencePayload; signature: Uint8Array } | null {
  const t = text.replace(/\s+/g, "");
  const parts = t.split(".");
  if (parts.length !== 3 || parts[0] !== LICENCE_PREFIX) return null;
  try {
    const payload = JSON.parse(new TextDecoder().decode(base64UrlDecode(parts[1]))) as LicencePayload;
    return { signed: `${parts[0]}.${parts[1]}`, payload, signature: base64UrlDecode(parts[2]) };
  } catch {
    return null;
  }
}

export const ECDSA_PARAMS = { name: "ECDSA", namedCurve: "P-256" } as const;
export const SIGN_PARAMS = { name: "ECDSA", hash: "SHA-256" } as const;

/** Verify with a base64 SPKI public key. Returns the payload, or a reason it was refused. */
export async function verifyLicence(text: string, publicKeySpkiBase64: string): Promise<{ ok: true; payload: LicencePayload } | { ok: false; reason: string }> {
  const parts = splitLicence(text);
  if (!parts) return { ok: false, reason: "This is not a licence file." };
  let key: CryptoKey;
  try {
    key = await crypto.subtle.importKey("spki", base64Decode(publicKeySpkiBase64), ECDSA_PARAMS, false, ["verify"]);
  } catch {
    return { ok: false, reason: "The licence check is not set up on this server (LICENCE_PUBLIC_KEY)." };
  }
  const valid = await crypto.subtle.verify(SIGN_PARAMS, key, parts.signature, new TextEncoder().encode(parts.signed));
  if (!valid) return { ok: false, reason: "This licence's signature is not valid." };
  const problems = payloadProblems(parts.payload);
  if (problems.length) return { ok: false, reason: `This licence is malformed (${problems.join(", ")}).` };
  return { ok: true, payload: parts.payload };
}

/** Sign a payload with a PKCS#8 private key (used by scripts/licence/sign.ts and tests only). */
export async function signLicence(payload: LicencePayload, privateKeyPkcs8Base64: string): Promise<string> {
  const problems = payloadProblems(payload);
  if (problems.length) throw new Error(`Invalid licence payload: ${problems.join(", ")}`);
  const key = await crypto.subtle.importKey("pkcs8", base64Decode(privateKeyPkcs8Base64), ECDSA_PARAMS, false, ["sign"]);
  const signed = `${LICENCE_PREFIX}.${base64UrlEncode(new TextEncoder().encode(JSON.stringify(payload)))}`;
  const sig = new Uint8Array(await crypto.subtle.sign(SIGN_PARAMS, key, new TextEncoder().encode(signed)));
  return `${signed}.${base64UrlEncode(sig)}`;
}

/** A new key pair as base64 (public SPKI for the deployment, private PKCS#8 for the provider's vault). */
export async function generateLicenceKeys(): Promise<{ publicKey: string; privateKey: string }> {
  const pair = (await crypto.subtle.generateKey(ECDSA_PARAMS, true, ["sign", "verify"])) as CryptoKeyPair;
  const pub = new Uint8Array(await crypto.subtle.exportKey("spki", pair.publicKey));
  const priv = new Uint8Array(await crypto.subtle.exportKey("pkcs8", pair.privateKey));
  const b64 = (b: Uint8Array) => btoa(String.fromCharCode(...b));
  return { publicKey: b64(pub), privateKey: b64(priv) };
}
