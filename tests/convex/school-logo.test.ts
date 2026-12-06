/**
 * Settings → School logo: only staff with settings:manage can set or remove it,
 * only PNG/JPEG/WebP up to 2 MB is kept (anything else is deleted from
 * storage), the old file is deleted on replace/remove, and the session
 * (sidebar, settings) carries the URL.
 *
 * convex-test does not record an upload's content type, so the accepted path
 * patches the school record directly and the type/size rule is tested as a
 * function; on a real deployment the browser's Content-Type is stored.
 */
import { describe, expect, test } from "vitest";
import { api } from "../../convex/_generated/api";
import { logoUploadProblem } from "../../convex/schools";
import { as, createSchool, errorCode, makeTest } from "./fixtures";

const blob = (bytes = 64) => new Blob([new Uint8Array(bytes)]);

describe("school logo", () => {
  test("type and size rule", () => {
    expect(logoUploadProblem({ contentType: "image/png", size: 1000 })).toBeNull();
    expect(logoUploadProblem({ contentType: "image/jpeg", size: 2 * 1024 * 1024 })).toBeNull();
    expect(logoUploadProblem({ contentType: "image/webp", size: 10 })).toBeNull();
    expect(logoUploadProblem({ contentType: "image/svg+xml", size: 10 })).not.toBeNull();
    expect(logoUploadProblem({ contentType: "application/pdf", size: 10 })).not.toBeNull();
    expect(logoUploadProblem({ contentType: "image/png", size: 2 * 1024 * 1024 + 1 })).not.toBeNull();
    expect(logoUploadProblem({ contentType: "image/png", size: 0 })).not.toBeNull();
    expect(logoUploadProblem({ size: 10 })).not.toBeNull();
  });

  test("only settings:manage can change it; a rejected upload is deleted", async () => {
    const t = makeTest();
    const A = await createSchool(t, "alpha");
    const admin = await as(t, A.users.admin);
    const teacher = await as(t, A.users.classTeacher);

    const upload = await t.run((ctx) => ctx.storage.store(blob()));
    expect(await errorCode(teacher.mutation(api.schools.setLogo, { storageId: upload }))).toBe("FORBIDDEN");
    expect(await errorCode(teacher.mutation(api.schools.removeLogo, {}))).toBe("FORBIDDEN");

    // No image content type → refused, and the file is really gone (the refusal is returned, not thrown).
    expect(await admin.mutation(api.schools.setLogo, { storageId: upload })).toMatchObject({ ok: false });
    expect(await t.run((ctx) => ctx.db.system.get(upload))).toBeNull();
    expect((await admin.query(api.schools.current, {})).school.logoUrl).toBeNull();
  });

  test("the logo URL reaches settings and the session; remove deletes the file", async () => {
    const t = makeTest();
    const A = await createSchool(t, "alpha");
    const admin = await as(t, A.users.admin);
    const logo = await t.run(async (ctx) => {
      const id = await ctx.storage.store(blob());
      await ctx.db.patch(A.schoolId, { logoStorageId: id });
      return id;
    });
    expect((await admin.query(api.schools.current, {})).school.logoUrl).toBeTruthy();
    expect((await admin.query(api.users.viewer, {})).school.logoUrl).toBeTruthy();

    await admin.mutation(api.schools.removeLogo, {});
    expect((await admin.query(api.schools.current, {})).school.logoUrl).toBeNull();
    expect(await t.run((ctx) => ctx.db.system.get(logo))).toBeNull();
  });
});
