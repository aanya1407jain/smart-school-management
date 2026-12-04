/**
 * Public website backend: the Start free trial / Book a demo form
 * (convex/leads.ts) and the module list (convex/site.ts).
 */
import { describe, expect, test } from "vitest";
import { api } from "../../convex/_generated/api";
import { canonicalIndianMobile } from "../../convex/leads";
import { errorCode, makeTest } from "./fixtures";

const form = {
  kind: "demo" as const, name: "Rajesh Sharma", role: "Principal", schoolName: "Aster Academy", city: "Indore", state: "Madhya Pradesh",
  studentBand: "300_1000" as const, phone: "+91 98765 43210", email: "Rajesh@Aster.test",
};

describe("lead form", () => {
  test("a valid request is stored, cleaned up and marked new", async () => {
    const t = makeTest();
    expect(await t.mutation(api.leads.submit, { ...form, modules: ["finance", "attendance"], message: "  Call after 4 pm  " })).toEqual({ ok: true });
    const [lead] = await t.run((ctx) => ctx.db.query("leads").collect());
    expect(lead).toMatchObject({ phone: "9876543210", email: "rajesh@aster.test", status: "new", modules: ["finance", "attendance"], message: "Call after 4 pm" });
  });

  test("the honeypot field silently drops bots", async () => {
    const t = makeTest();
    expect(await t.mutation(api.leads.submit, { ...form, modules: [], website: "http://spam" })).toEqual({ ok: true });
    expect(await t.run((ctx) => ctx.db.query("leads").collect())).toHaveLength(0);
  });

  test("bad phone, email or missing fields are refused with the field name", async () => {
    const t = makeTest();
    const fieldOf = async (patch: Record<string, unknown>) => {
      try { await t.mutation(api.leads.submit, { ...form, modules: [], ...patch }); return "OK"; } catch (e) { return Object.keys((e as { data: { fields?: object } }).data.fields ?? {})[0]; }
    };
    expect(await fieldOf({ phone: "12345" })).toBe("phone");
    expect(await fieldOf({ email: "not-an-email" })).toBe("email");
    expect(await fieldOf({ schoolName: " " })).toBe("schoolName");
    expect(await fieldOf({ name: "x".repeat(81) })).toBe("name");
  });

  test("at most 3 requests per email or phone in a day", async () => {
    const t = makeTest();
    for (let i = 0; i < 3; i++) await t.mutation(api.leads.submit, { ...form, modules: [] });
    expect(await errorCode(t.mutation(api.leads.submit, { ...form, modules: [] }))).toBe("RATE_LIMITED");
    expect(await errorCode(t.mutation(api.leads.submit, { ...form, modules: [], email: "new@aster.test" }))).toBe("RATE_LIMITED"); // same phone
    expect(await errorCode(t.mutation(api.leads.submit, { ...form, modules: [], email: "new@aster.test", phone: "9123456780" }))).toBe("NO_ERROR");
  });

  test("Indian mobile numbers", () => {
    expect(canonicalIndianMobile("098765 43210")).toBe("9876543210");
    expect(canonicalIndianMobile("0091-9876543210")).toBe("9876543210");
    expect(canonicalIndianMobile("5876543210")).toBeNull();
  });
});

describe("public site data", () => {
  test("the five sellable modules, from the product catalogue", async () => {
    const t = makeTest();
    const modules = await t.query(api.site.modules, {});
    expect(modules.map((m) => m.key)).toEqual(["students", "academics", "attendance", "finance", "administration"]);
    expect(modules[0]).toMatchObject({ label: "Student Management" });
    expect(await t.query(api.site.trialFacts, {})).toEqual({ trialDays: 120, readOnlyDaysAfterTrial: 30 });
  });
});
