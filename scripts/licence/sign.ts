/**
 * Issue a licence for a self-hosted school (provider only).
 *
 *   npx tsx scripts/licence/sign.ts <private-key-file> '<payload JSON>'
 *
 * Payload (see convex/model/licenceFormat.ts):
 *   {"v":1,"licenceId":"GVS-2027-001","holder":"Green Valley School","schoolCode":"GVS",
 *    "issuedAt":"2026-12-04","expiresAt":"2027-12-31",
 *    "modules":["students","academics","attendance","finance","administration"],"maxStudents":1200}
 *
 * Prints the licence text to send to the school (they paste it in the app, or
 * the deployment operator runs licence:installFromCli).
 */
import { readFileSync } from "node:fs";
import { signLicence, type LicencePayload } from "../../convex/model/licenceFormat";

const [keyFile, json] = process.argv.slice(2);
if (!keyFile || !json) {
  console.error("Usage: npx tsx scripts/licence/sign.ts <private-key-file> '<payload JSON>'");
  process.exit(1);
}
async function main(file: string, raw: string) {
  const payload = JSON.parse(raw) as LicencePayload;
  console.log(await signLicence(payload, readFileSync(file, "utf8").trim()));
}
// No top-level await: tsx runs this file as CommonJS.
main(keyFile, json).catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
