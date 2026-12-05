/**
 * src/lib/utils/xlsx.ts writes real .xlsx files: read them back with the same
 * library the import wizard uses (read-excel-file).
 */
import { describe, expect, test } from "vitest";
import readXlsxFile from "read-excel-file/universal";
import { buildXlsx, columnLetter } from "@/lib/utils/xlsx";

const asBlob = (bytes: Uint8Array) => new Blob([bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer]);

describe("xlsx writer", () => {
  test("column letters", () => {
    expect([0, 25, 26, 27, 51, 52, 701, 702].map(columnLetter)).toEqual(["A", "Z", "AA", "AB", "AZ", "BA", "ZZ", "AAA"]);
  });

  test("round-trips text, Hindi, symbols and formula-looking cells as plain text", async () => {
    const rows = [
      ["Name", "Login ID", "Note"],
      ["Aarav Sharma", "STU-0001", "=HYPERLINK(\"http://x\")"],
      ["अनन्या", "STU-0002", "a & b < c > \"d\""],
      ["", "STU-0003", "+91 98765 43210"],
    ];
    const bytes = buildXlsx(rows, "Students");
    expect([bytes[0], bytes[1]]).toEqual([0x50, 0x4b]); // "PK": a zip
    const sheets = (await readXlsxFile(asBlob(bytes))) as unknown as { sheet: string; data: unknown[][] }[];
    expect(sheets[0].sheet).toBe("Students");
    expect(sheets[0].data.map((r) => r.map((c) => (c === null ? "" : String(c))))).toEqual(rows);
  });

  test("a header-only sheet is still a valid workbook", async () => {
    const sheets = (await readXlsxFile(asBlob(buildXlsx([["Only", "Header"]])))) as unknown as { data: unknown[][] }[];
    expect(sheets[0].data).toEqual([["Only", "Header"]]);
  });
});
