/**
 * Create the licence signing key pair (provider only, once).
 *
 *   npx tsx scripts/licence/keygen.ts <path-for-private-key>
 *
 * Writes the PRIVATE key (base64 PKCS#8) to the given file — keep it in the
 * provider's password vault, never in the repository or on a school server —
 * and prints the PUBLIC key, which each self-hosted deployment sets as
 * LICENCE_PUBLIC_KEY (npx convex env set LICENCE_PUBLIC_KEY <value>).
 */
import { existsSync, writeFileSync } from "node:fs";
import { generateLicenceKeys } from "../../convex/model/licenceFormat";

const out = process.argv[2];
if (!out) {
  console.error("Usage: npx tsx scripts/licence/keygen.ts <path-for-private-key>");
  process.exit(1);
}
if (existsSync(out)) {
  console.error(`${out} already exists; refusing to overwrite a private key.`);
  process.exit(1);
}
async function main(file: string) {
  const { publicKey, privateKey } = await generateLicenceKeys();
  writeFileSync(file, privateKey + "\n", { mode: 0o600 });
  console.log(`Private key written to ${file} (keep it secret).`);
  console.log("LICENCE_PUBLIC_KEY=" + publicKey);
}
// No top-level await: tsx runs this file as CommonJS.
main(out).catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
