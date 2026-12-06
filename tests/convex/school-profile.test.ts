/** Settings → School information: the Principal's name is stored for live schools. */
import { describe, expect, test } from "vitest";
import { api } from "../../convex/_generated/api";
import { as, createSchool, errorCode, makeTest } from "./fixtures";

describe("school profile", () => {
  test("the principal's name is saved, trimmed and only by settings:manage", async () => {
    const t = makeTest();
    const A = await createSchool(t, "alpha");
    const admin = await as(t, A.users.admin);
    const teacher = await as(t, A.users.classTeacher);

    expect((await admin.query(api.schools.current, {})).school.principalName).toBeUndefined();
    expect(await errorCode(teacher.mutation(api.schools.updateProfile, { principalName: "X" }))).toBe("FORBIDDEN");

    await admin.mutation(api.schools.updateProfile, { principalName: "  Dr. Meera Nair  " });
    expect((await admin.query(api.schools.current, {})).school.principalName).toBe("Dr. Meera Nair");
  });
});
