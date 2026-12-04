/**
 * Students: admission with enrollment, enrolling and ending enrollments, the
 * student profile, rosters, enrollment and roll-number history, and student
 * totals. Moved from convex/academics.ts (which keeps the Core school
 * structure). Functions keep their original wrappers.
 *
 * The profile's attendance, results, homework and fee sections come from the
 * owning modules through providers (core/registry.ts): a module that is not
 * shipped in this build contributes an empty section, exactly as a module the
 * school has not enabled does.
 */
import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { schoolQuery, moduleQuery, moduleMutation } from "./core/functions";
import {
  getCurrentAcademicYearId, getInSchool, hasPermission, linkedStudentIds, requirePermission,
  requireSectionRead, requireStudentAccess,
} from "./core/authorization";
import { AppError, conflict, invalid, invalidRelationship } from "./core/errors";
import { assertIsoDate, assertNonEmpty, vGender, vPreviousSchool } from "./core/validators";
import { maybeProvider } from "./core/registry";
import { activeRoster, fullName, teacherDisplayName } from "./model/academics";
import { auditDiff, writeAudit } from "./model/audit";
import { compareRosterEntries, renumberSections } from "./model/rollNumbers";
import { nextAdmissionNumber } from "./model/counters";
import { assertScholarNoAvailable, parseScholarNo, possibleDuplicates, scholarForNewStudent, syncScholarCounter } from "./model/scholarNumbers";
import { renameLoginId, schoolLoginId } from "./model/accounts";
import { canonicalLoginId } from "./model/loginIds";
import { activeStudentRecordIds, enrolledInSection, enrolledStudents } from "./model/studentCounts";
import { enabledList, moduleStateOf } from "./model/modules";
import type { ModuleKey } from "./core/modules";
import {
  currentYear,
  parentContactsOf,
  placement,
  studentFields,
  siblingsOf,
  accountOfStudent,
} from "./model/studentRecords";

const studentsQuery = moduleQuery("students");

const studentsMutation = moduleMutation("students");

/**
 * One student's profile (admin / teacher / student-portal views).
 *
 * Access is decided on the server by the same three tiers as every other
 * student-data function (requireStudentAccess): school-wide staff
 * (students:read:all), a teacher whose scope includes the student's CURRENT
 * section (students:read:assigned), or the student themself
 * (profile:read:own). Anyone else — including another school — gets
 * NOT_FOUND. The response lists explicit fields only (never spread documents):
 * parent-contact phone/email only for school-wide staff and the student, fee
 * details only for fee staff and the student. Returns null for a malformed id.
 * Core (always available); each section follows the school's module
 * entitlements: attendance → Attendance, results and homework → Academics,
 * fees → Finance. A disabled module's section is empty / null.
 */
export const getStudentProfile = schoolQuery({
  // A route parameter: validated here with normalizeId (an unknown or malformed id is "not found").
  args: { studentId: v.string() },
  handler: async (ctx, args) => {
    const studentId = ctx.db.normalizeId("students", args.studentId);
    if (!studentId) return null;
    const student = await requireStudentAccess(ctx, studentId, { all: "students:read:all", assigned: "students:read:assigned", own: "profile:read:own" });
    const schoolWide = hasPermission(ctx.actor, "students:read:all");
    const own = (await linkedStudentIds(ctx, ctx.actor)).includes(student._id);
    const year = await currentYear(ctx, ctx.actor.schoolId);
    const { enrollmentState, enrollment, row } = await placement(ctx, student, year);
    const activeSection = row && row.status === "active" ? await ctx.db.get(row.sectionId) : null;
    const modules = await moduleStateOf(ctx, ctx.actor.schoolId);
    const on = (k: ModuleKey) => modules.enabled.has(k);
    const attendance = maybeProvider("attendance.studentRecords");
    const results = maybeProvider("examinations.studentResults");
    const homework = maybeProvider("academics.studentHomework");
    const ledger = maybeProvider("fees.studentLedger");
    const canSeeFees = on("finance") && (hasPermission(ctx.actor, "fees:manage") || (own && hasPermission(ctx.actor, "fees:read:own")));
    return {
      access: schoolWide ? ("school" as const) : own ? ("own" as const) : ("assigned" as const),
      student: studentFields(student),
      academicYear: year ? { academicYearId: year._id, name: year.name } : null,
      enrollmentState,
      enrollment,
      parentContacts: await parentContactsOf(ctx, student, schoolWide || own),
      // BUG-012: Dynamic siblings and account details
      siblings: await siblingsOf(ctx, student),
      account: await accountOfStudent(ctx, student),
      modules: enabledList(modules),
      // Module sections: present only when the module is shipped (provider) AND enabled for the school.
      attendance: on("attendance") && year && attendance ? await attendance.recordsInYear(ctx, student._id, year) : [],
      results: on("academics") && results ? await results.publishedResults(ctx, student) : [],
      homework: on("academics") && homework && activeSection && activeSection.schoolId === ctx.actor.schoolId ? await homework.homeworkFor(ctx, student, activeSection) : [],
      fees: canSeeFees && year && ledger ? await ledger.ledger(ctx, student, year) : null,
    };
  },
});

/** Students actively enrolled in a section (admin: any; teacher: own scope). */
export const sectionRoster = schoolQuery({
  args: { sectionId: v.id("sections") },
  handler: async (ctx, { sectionId }) => {
    const section = await requireSectionRead(ctx, sectionId, { all: "students:read:all", assigned: "students:read:assigned" });
    const roster = await activeRoster(ctx, section._id);
    return {
      section: { _id: section._id, displayName: section.displayName },
      students: roster.map(({ student, enrollment }) => ({ studentId: student._id, name: fullName(student), admissionNo: student.admissionNo, rollNo: enrollment.rollNo ?? null, gender: student.gender ?? null })),
    };
  },
});

/** Largest list of not-yet-enrolled students returned at once. */
export const MAX_UNENROLLED = 500;

/**
 * Active students with NO active enrollment in a year (default: current
 * year), in roster order, for the "enrol students" workflow. Bounded.
 */
export const listUnenrolledStudents = studentsQuery({
  args: { academicYearId: v.optional(v.id("academicYears")) },
  handler: async (ctx, { academicYearId }) => {
    requirePermission(ctx.actor, "students:write");
    const yearId = academicYearId ? (await getInSchool(ctx, "academicYears", academicYearId, "Academic year"))._id : await getCurrentAcademicYearId(ctx, ctx.actor.schoolId);
    const students = await ctx.db.query("students").withIndex("by_school_status_name", (q) => q.eq("schoolId", ctx.actor.schoolId).eq("status", "active")).take(5001);
    if (students.length > 5000) throw conflict("More than 5000 active students; this list needs pagination.");
    const out = [];
    for (const s of students) {
      const enr = await ctx.db.query("enrollments").withIndex("by_student_year", (q) => q.eq("studentId", s._id).eq("academicYearId", yearId)).collect();
      if (enr.some((e) => e.status === "active")) continue;
      out.push({ studentId: s._id, name: fullName(s), admissionNo: s.admissionNo, firstName: s.firstName, lastName: s.lastName });
    }
    out.sort((a, b) => compareRosterEntries({ enrollmentId: "", studentId: a.studentId, firstName: a.firstName, lastName: a.lastName }, { enrollmentId: "", studentId: b.studentId, firstName: b.firstName, lastName: b.lastName }));
    return { students: out.slice(0, MAX_UNENROLLED).map(({ firstName: _f, lastName: _l, ...r }) => r), truncated: out.length > MAX_UNENROLLED, total: out.length };
  },
});

/**
 * Place a student in a section for that section's academic year. A student has
 * at most one ACTIVE enrollment per year; moving sections closes the old one
 * (history is kept, never overwritten). Roll numbers are system-assigned: the
 * destination section — and, for a transfer, the source section — is
 * renumbered alphabetically in this same transaction (model/rollNumbers.ts).
 *
 * BUG-001 Fix: Enforce fail-closed if multiple active enrollments exist.
 */
export const enrollStudent = studentsMutation({
  args: { studentId: v.id("students"), sectionId: v.id("sections"), startDate: v.string() },
  handler: async (ctx, a) => {
    requirePermission(ctx.actor, "students:write");
    assertIsoDate(a.startDate, "startDate");
    const student = await getInSchool(ctx, "students", a.studentId, "Student");
    const section = await getInSchool(ctx, "sections", a.sectionId, "Section");
    const year = await getInSchool(ctx, "academicYears", section.academicYearId);
    if (a.startDate < year.startDate || a.startDate > year.endDate) throw invalidRelationship("The start date is outside the section's academic year.");
    
    const current = await ctx.db.query("enrollments").withIndex("by_student_year", (q) => q.eq("studentId", student._id).eq("academicYearId", year._id)).collect();
    const activeList = current.filter((e) => e.status === "active");

    // Fail-closed against data anomalies (BUG-001)
    if (activeList.length > 1) {
      throw conflict(`Multiple active enrollments detected for student ${student.admissionNo} in year ${year.name}. Please resolve data inconsistencies before enrolling.`);
    }

    const active = activeList[0];
    if (active?.sectionId === section._id) throw conflict("The student is already enrolled in this section.");
    if (active) await ctx.db.patch(active._id, { status: "transferred", endDate: a.startDate });

    const id = await ctx.db.insert("enrollments", {
      schoolId: ctx.actor.schoolId, studentId: student._id, academicYearId: year._id, classId: section.classId, sectionId: section._id,
      status: "active", startDate: a.startDate,
    });
    await renumberSections(ctx, [section._id, ...(active ? [active.sectionId] : [])]);
    await writeAudit(ctx, {
      schoolId: ctx.actor.schoolId, actor: ctx.actor, action: active ? "enrollment.transferred" : "enrollment.created", entity: { table: "enrollments", id },
      summary: `${fullName(student)} enrolled in ${section.displayName} (${year.name})`, metadata: { previousSectionId: active?.sectionId ?? null },
    });
    return id;
  },
});

/**
 * End a student's active enrollment (left the school, withdrawn, completed).
 * The enrollment is kept as history; the section is renumbered in the same
 * transaction so the remaining roster stays 1..n.
 */
export const endEnrollment = studentsMutation({
  args: {
    enrollmentId: v.id("enrollments"),
    status: v.union(v.literal("withdrawn"), v.literal("completed")),
    endDate: v.string(),
  },
  handler: async (ctx, { enrollmentId, status, endDate }) => {
    requirePermission(ctx.actor, "students:write");
    assertIsoDate(endDate, "endDate");
    const enrollment = await getInSchool(ctx, "enrollments", enrollmentId, "Enrollment");
    if (enrollment.status !== "active") throw conflict("This enrollment is not active.");
    if (endDate < enrollment.startDate) throw invalidRelationship("The end date is before the enrollment started.");
    await ctx.db.patch(enrollment._id, { status, endDate }); // its last roll number stays as history
    await renumberSections(ctx, [enrollment.sectionId]);
    const student = await ctx.db.get(enrollment.studentId);
    await writeAudit(ctx, {
      schoolId: ctx.actor.schoolId, actor: ctx.actor, action: "enrollment.ended", entity: { table: "enrollments", id: enrollment._id },
      summary: `${student ? fullName(student) : "Student"} left the section (${status})`, metadata: { sectionId: enrollment.sectionId, status },
    });
    return { ok: true as const };
  },
});

/**
 * Trim and check a transfer student's previous-school details: the school name
 * is required, other fields are optional and length-limited, and the TC cannot
 * be dated after the admission. Empty optional fields are dropped.
 */
function parsePreviousSchool(p: { name: string; board?: string; lastClassPassed?: string; tcNumber?: string; tcIssueDate?: string; leavingReason?: string }, admissionDate: string) {
  const opt = (value: string | undefined, field: string, max: number) => {
    const t = value?.trim();
    if (!t) return undefined;
    if (t.length > max) throw invalid(`${field} is too long (max ${max} characters)`, { [field]: "Too long" });
    return t;
  };
  const tcIssueDate = p.tcIssueDate?.trim() ? assertIsoDate(p.tcIssueDate.trim(), "previousSchool.tcIssueDate") : undefined;
  if (tcIssueDate && tcIssueDate > admissionDate) throw invalid("The transfer certificate cannot be dated after the admission date.", { "previousSchool.tcIssueDate": "After the admission date" });
  const out = {
    name: assertNonEmpty(p.name, "previousSchool.name", 120),
    board: opt(p.board, "previousSchool.board", 60),
    lastClassPassed: opt(p.lastClassPassed, "previousSchool.lastClassPassed", 40),
    tcNumber: opt(p.tcNumber, "previousSchool.tcNumber", 60),
    tcIssueDate,
    leavingReason: opt(p.leavingReason, "previousSchool.leavingReason", 200),
  };
  return Object.fromEntries(Object.entries(out).filter(([, val]) => val !== undefined)) as typeof out;
}

/**
 * Admit ONE student from the admin form: student record + current-year
 * enrollment + parent contact, in one transaction.
 *
 * BUG-005 Fix: dual-writes `lastNameKey` for lowercase duplicate detection.
 */
export const createStudentWithEnrollment = studentsMutation({
  args: {
    firstName: v.string(),
    lastName: v.string(),
    gender: v.optional(vGender),
    dateOfBirth: v.string(),
    admissionDate: v.string(),
    email: v.optional(v.string()),
    phone: v.optional(v.string()),
    address: v.string(),
    bloodGroup: v.optional(v.string()),
    classId: v.id("classes"),
    sectionId: v.id("sections"),
    scholarNo: v.optional(v.string()),
    confirmNotDuplicate: v.optional(v.boolean()),
    /** Transfer student: the previous school and its incoming TC. */
    previousSchool: v.optional(vPreviousSchool),
    parentContact: v.object({
      name: v.string(),
      relation: v.string(),
      phone: v.string(),
      email: v.optional(v.string()),
      occupation: v.optional(v.string()),
    }),
  },
  handler: async (ctx, a) => {
    requirePermission(ctx.actor, "students:write");
    assertIsoDate(a.admissionDate, "admissionDate");
    assertIsoDate(a.dateOfBirth, "dateOfBirth");
    if (a.dateOfBirth >= a.admissionDate) throw invalid("The date of birth must be before the admission date.", { dateOfBirth: "Must be before the admission date" });
    const firstName = assertNonEmpty(a.firstName, "firstName", 50);
    const lastName = assertNonEmpty(a.lastName, "lastName", 50);
    const lastNameKey = lastName.trim().toLowerCase();
    const address = assertNonEmpty(a.address, "address", 200);
    const contactName = assertNonEmpty(a.parentContact.name, "parentContact.name", 80);
    const contactRelation = assertNonEmpty(a.parentContact.relation, "parentContact.relation", 30);
    const contactPhone = normalizePhone(a.parentContact.phone, "parentContact.phone");
    const phone = a.phone?.trim() ? normalizePhone(a.phone, "phone") : undefined;
    const email = a.email?.trim() ? a.email.trim() : undefined;
    const previousSchool = a.previousSchool ? parsePreviousSchool(a.previousSchool, a.admissionDate) : undefined;

    const cls = await getInSchool(ctx, "classes", a.classId, "Class");
    const section = await getInSchool(ctx, "sections", a.sectionId, "Section");
    if (section.classId !== cls._id) throw mismatch(`Section ${section.displayName} does not belong to ${cls.name}.`, { sectionId: "Not a section of the selected class" });
    const yearId = await getCurrentAcademicYearId(ctx, ctx.actor.schoolId);
    if (section.academicYearId !== yearId) throw mismatch(`Section ${section.displayName} is not in the current academic year.`, { sectionId: "Not in the current academic year" });
    const year = (await ctx.db.get(yearId))!;
    if (a.admissionDate > year.endDate) throw mismatch("The admission date is after the current academic year.", { admissionDate: "After the current academic year" });

    const school = (await ctx.db.get(ctx.actor.schoolId))!;
    const scholar = parseScholarNo(a.scholarNo);
    if (scholar) await assertScholarNoAvailable(ctx, school._id, scholar.scholarNoKey);

    const duplicates = await possibleDuplicates(ctx, school._id, { firstName, lastName, dateOfBirth: a.dateOfBirth });
    if (duplicates.length && a.confirmNotDuplicate !== true) {
      throw new AppError("CONFLICT", `A student named ${firstName} ${lastName} with the same date of birth already exists (${duplicates.map((d) => d.scholarNo ? `scholar no. ${d.scholarNo}` : d.admissionNo).join(", ")}). Re-enrol that student instead, or confirm this is a different child.`, { duplicateOf: duplicates.map((d) => d._id).join(",") });
    }

    const scholarNo = await scholarForNewStudent(ctx, school._id, scholar);
    const admissionNo = scholarNo?.scholarNo ?? await nextAdmissionNumber(ctx, school, a.admissionDate.slice(0, 4));
    const studentId = await ctx.db.insert("students", {
      schoolId: school._id, admissionNo, firstName, lastName, lastNameKey, status: "active", admissionDate: a.admissionDate, dateOfBirth: a.dateOfBirth, address,
      ...(scholarNo ?? {}),
      ...(a.gender ? { gender: a.gender } : {}), ...(email ? { email } : {}), ...(phone ? { phone } : {}),
      ...(a.bloodGroup?.trim() ? { bloodGroup: a.bloodGroup.trim() } : {}),
      ...(previousSchool ? { previousSchool } : {}),
    } as any);

    const existingContact = await ctx.db.query("guardians").withIndex("by_school_phone", (q) => q.eq("schoolId", school._id).eq("phone", contactPhone)).first();
    const contactId = existingContact?._id ?? await ctx.db.insert("guardians", {
      schoolId: school._id, name: contactName, phone: contactPhone, address,
      ...(a.parentContact.email?.trim() ? { email: a.parentContact.email.trim() } : {}),
      ...(a.parentContact.occupation?.trim() ? { occupation: a.parentContact.occupation.trim() } : {}),
    });
    await ctx.db.insert("guardianLinks", { schoolId: school._id, guardianId: contactId, studentId, relationship: contactRelation, isPrimary: true });

    const startDate = a.admissionDate < year.startDate ? year.startDate : a.admissionDate;
    const enrollmentId = await ctx.db.insert("enrollments", {
      schoolId: school._id, studentId, academicYearId: yearId, classId: cls._id, sectionId: section._id, status: "active", startDate,
    });
    await renumberSections(ctx, [section._id]);

    const classTeacher = section.classTeacherId ? await ctx.db.get(section.classTeacherId) : null;
    const warnings: string[] = [];
    if (existingContact && existingContact.name.trim().toLowerCase() !== contactName.toLowerCase()) {
      warnings.push(`Phone ${contactPhone} already belongs to parent contact ${existingContact.name}; the student was linked to them.`);
    }
    if (!classTeacher || classTeacher.schoolId !== school._id) {
      warnings.push(`Section ${section.displayName} has no class teacher yet — assign one in Academics so attendance can be marked.`);
    }
    await writeAudit(ctx, {
      schoolId: school._id, actor: ctx.actor, action: "student.admitted", entity: { table: "students", id: studentId },
      summary: `Admitted ${fullName({ firstName, lastName })} (${admissionNo}) to ${section.displayName} (${year.name})`,
      metadata: { enrollmentId, sectionId: section._id, parentContactReused: !!existingContact, ...(scholarNo ? { scholarNo: scholarNo.scholarNo, scholarNoAutomatic: !scholar } : {}), ...(duplicates.length ? { confirmedNotDuplicateOf: duplicates.map((d) => d.admissionNo) } : {}) },
    });
    const rollNo = (await ctx.db.get(enrollmentId))?.rollNo ?? null;
    return {
      studentId,
      admissionNo,
      scholarNo: scholarNo?.scholarNo ?? null,
      section: section.displayName,
      rollNo,
      classTeacher: classTeacher && classTeacher.schoolId === school._id ? teacherDisplayName(classTeacher) : null,
      warnings,
    };
  },
});

const mismatch = (message: string, fields: Record<string, string>) => new AppError("INVALID_RELATIONSHIP", message, fields);

function normalizePhone(raw: string, field: string): string {
  const value = raw.trim();
  const digits = value.replace(/\D/g, "");
  if (!/^\+?[\d\s()-]+$/.test(value) || digits.length < 7 || digits.length > 15) throw invalid(`"${value}" is not a valid phone number.`, { [field]: "Enter a valid phone number" });
  return value.replace(/\s+/g, " ");
}

/**
 * Edit a student's own profile fields (admin `students:write`).
 *
 * BUG-005 Fix: Dual-writes `lastNameKey` when lastName is modified.
 * BUG-006 Fix: Allows clearing `gender` value cleanly.
 */
export const updateStudentProfile = studentsMutation({
  args: {
    studentId: v.id("students"),
    firstName: v.optional(v.string()),
    lastName: v.optional(v.string()),
    gender: v.optional(v.union(vGender, v.literal(""), v.null())),
    dateOfBirth: v.optional(v.string()),
    email: v.optional(v.string()),
    phone: v.optional(v.string()),
    address: v.optional(v.string()),
    bloodGroup: v.optional(v.string()),
    scholarNo: v.optional(v.string()),
  },
  handler: async (ctx, a) => {
    requirePermission(ctx.actor, "students:write");
    const student = await getInSchool(ctx, "students", a.studentId, "Student");
    const patch: Partial<Doc<"students">> & { lastNameKey?: string } = {};

    if (a.scholarNo !== undefined) {
      const scholar = parseScholarNo(a.scholarNo);
      if (scholar) {
        await assertScholarNoAvailable(ctx, ctx.actor.schoolId, scholar.scholarNoKey, student._id);
        await syncScholarCounter(ctx, ctx.actor.schoolId, scholar.scholarNoKey);
      }
      const account = (await ctx.db.query("schoolMemberships").withIndex("by_student", (q) => q.eq("studentId", student._id)).collect())
        .find((m) => m.schoolId === ctx.actor.schoolId && m.role === "student");
      if (account && scholar?.scholarNoKey !== student.scholarNoKey) {
        if (!scholar) throw invalid("This student signs in with their scholar number, so it cannot be removed.", { scholarNo: "Required: used to sign in" });
        const login = canonicalLoginId(scholar.scholarNoKey);
        if (!login) throw invalid("This scholar number cannot be used to sign in (letters, digits, . _ - only).", { scholarNo: "Not usable as a Login ID" });
        await renameLoginId(ctx, account, await schoolLoginId(ctx, ctx.actor.schoolId, login, "scholarNo"));
      }
      patch.scholarNo = scholar?.scholarNo;
      patch.scholarNoKey = scholar?.scholarNoKey;
    }

    if (a.firstName !== undefined) patch.firstName = assertNonEmpty(a.firstName, "firstName", 80);
    if (a.lastName !== undefined) {
      patch.lastName = assertNonEmpty(a.lastName, "lastName", 80);
      patch.lastNameKey = patch.lastName.trim().toLowerCase();
    }
    
    // BUG-006: Gender clearing support
    if (a.gender !== undefined) {
      patch.gender = a.gender === "" || a.gender === null ? undefined : a.gender;
    }

    if (a.dateOfBirth !== undefined) {
      if (a.dateOfBirth.trim() === "") patch.dateOfBirth = undefined;
      else {
        assertIsoDate(a.dateOfBirth, "dateOfBirth");
        const school = (await ctx.db.get(ctx.actor.schoolId))!;
        const today = new Intl.DateTimeFormat("en-CA", { timeZone: school.timezone, year: "numeric", month: "2-digit", day: "2-digit" }).format(Date.now());
        if (a.dateOfBirth >= today) throw invalid("Date of birth must be in the past.", { dateOfBirth: "Not in the past" });
        patch.dateOfBirth = a.dateOfBirth;
      }
    }
    if (a.email !== undefined) {
      const e = a.email.trim().toLowerCase();
      if (e && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) throw invalid("Enter a valid email address", { email: "Invalid email" });
      patch.email = e || undefined;
    }
    if (a.phone !== undefined) patch.phone = a.phone.trim() ? normalizePhone(a.phone, "phone") : undefined;
    if (a.address !== undefined) patch.address = a.address.trim() ? assertNonEmpty(a.address, "address", 200) : undefined;
    if (a.bloodGroup !== undefined) {
      const bg = a.bloodGroup.trim().toUpperCase();
      if (bg && !/^(A|B|AB|O)[+-]$/.test(bg)) throw invalid("Blood group must look like A+, O- or AB+.", { bloodGroup: "Invalid" });
      patch.bloodGroup = bg || undefined;
    }

    const changed = (Object.keys(patch) as (keyof typeof patch)[]).filter((k) => patch[k] !== (student as any)[k]);
    if (changed.length === 0) return { changed: [], renumberedSections: 0 };
    await ctx.db.patch(student._id, patch as any);

    const nameChanged = changed.includes("firstName") || changed.includes("lastName");
    let renumbered: Id<"sections">[] = [];
    if (nameChanged) {
      const years = await ctx.db.query("enrollments").withIndex("by_student_year", (q) => q.eq("studentId", student._id)).collect();
      renumbered = years.filter((e) => e.schoolId === ctx.actor.schoolId && e.status === "active").map((e) => e.sectionId);
      await renumberSections(ctx, renumbered);
    }
    await writeAudit(ctx, {
      schoolId: ctx.actor.schoolId, actor: ctx.actor, action: "student.updated", entity: { table: "students", id: student._id },
      summary: `Updated ${fullName({ firstName: patch.firstName ?? student.firstName, lastName: patch.lastName ?? student.lastName })} (${student.admissionNo})`,
      metadata: {
        fields: changed,
        ...auditDiff(student as unknown as Record<string, unknown>, patch as Record<string, unknown>, changed.filter((k) => k !== "lastNameKey" && k !== "scholarNoKey")),
        scholarNo: patch.scholarNo ?? student.scholarNo ?? null,
        renumberedSections: renumbered.length,
      },
    });
    return { changed, renumberedSections: renumbered.length };
  },
});

/**
 * BUG-003: Dedicated mutation to update guardian/parent details.
 */
export const updateGuardian = studentsMutation({
  args: {
    guardianId: v.id("guardians"),
    name: v.optional(v.string()),
    phone: v.optional(v.string()),
    email: v.optional(v.string()),
    occupation: v.optional(v.string()),
    address: v.optional(v.string()),
  },
  handler: async (ctx, a) => {
    requirePermission(ctx.actor, "students:write");
    const guardian = await getInSchool(ctx, "guardians", a.guardianId, "Guardian");
    const patch: Partial<Doc<"guardians">> = {};

    if (a.name !== undefined) patch.name = assertNonEmpty(a.name, "name", 80);
    if (a.phone !== undefined) patch.phone = normalizePhone(a.phone, "phone");
    if (a.email !== undefined) {
      const e = a.email.trim().toLowerCase();
      if (e && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) throw invalid("Enter a valid email address", { email: "Invalid email" });
      patch.email = e || undefined;
    }
    if (a.occupation !== undefined) patch.occupation = a.occupation.trim() || undefined;
    if (a.address !== undefined) patch.address = a.address.trim() ? assertNonEmpty(a.address, "address", 200) : undefined;

    await ctx.db.patch(guardian._id, patch);
    await writeAudit(ctx, {
      schoolId: ctx.actor.schoolId,
      actor: ctx.actor,
      action: "guardian.updated" as any,
      entity: { table: "guardians", id: guardian._id },
      summary: `Updated contact details for guardian ${guardian.name}`,
      metadata: { updatedFields: Object.keys(patch) },
    });

    return { ok: true as const };
  },
});

export const enrollmentHistory = studentsQuery({
  args: { studentId: v.id("students") },
  handler: async (ctx, { studentId }) => {
    const student = await requireStudentAccess(ctx, studentId, { all: "students:read:all", own: "profile:read:own" });
    const years = await ctx.db.query("academicYears").withIndex("by_school_start", (q) => q.eq("schoolId", ctx.actor.schoolId)).collect();
    const out = [];
    for (const y of years) {
      for (const e of await ctx.db.query("enrollments").withIndex("by_student_year", (q) => q.eq("studentId", student._id).eq("academicYearId", y._id)).collect()) {
        if (e.schoolId !== ctx.actor.schoolId) continue;
        const [klass, section] = [await ctx.db.get(e.classId), await ctx.db.get(e.sectionId)];
        out.push({
          enrollmentId: e._id, academicYear: y.name, yearStart: y.startDate, className: klass?.name ?? "", section: section?.displayName ?? "",
          status: e.status, startDate: e.startDate, endDate: e.endDate ?? null, rollNo: e.rollNo ?? null,
        });
      }
    }
    return out.sort((a, b) => b.yearStart.localeCompare(a.yearStart) || b.startDate.localeCompare(a.startDate) || (a.status === "active" ? -1 : 1));
  },
});

export const rollNumberHistory = studentsQuery({
  args: { studentId: v.id("students") },
  handler: async (ctx, { studentId }) => {
    const student = await requireStudentAccess(ctx, studentId, { all: "students:read:all", own: "profile:read:own" });
    const rows = await ctx.db.query("rollNumberHistory").withIndex("by_school_student", (q) => q.eq("schoolId", ctx.actor.schoolId).eq("studentId", student._id)).order("desc").take(200);
    const names = new Map<string, string>();
    const nameOf = async (id: Id<"sections"> | Id<"academicYears">) => {
      if (!names.has(id)) {
        const doc = await ctx.db.get(id);
        names.set(id, doc ? ("displayName" in doc ? doc.displayName : doc.name) : "");
      }
      return names.get(id)!;
    };
    const out = [];
    for (const r of rows) {
      out.push({
        enrollmentId: r.enrollmentId, academicYear: await nameOf(r.academicYearId), section: await nameOf(r.sectionId),
        fromRollNo: r.fromRollNo ?? null, toRollNo: r.toRollNo, changedAt: r.changedAt, reason: r.reason,
      });
    }
    return out;
  },
});

export const studentCounts = studentsQuery({
  args: { sectionId: v.optional(v.id("sections")) },
  handler: async (ctx, { sectionId }) => {
    requirePermission(ctx.actor, "students:read:all");
    const yearId = await getCurrentAcademicYearId(ctx, ctx.actor.schoolId);
    const year = (await ctx.db.get(yearId))!;
    const active = await activeStudentRecordIds(ctx, ctx.actor.schoolId);
    const enrolled = await enrolledStudents(ctx, ctx.actor.schoolId, yearId, active);
    let notEnrolled = 0;
    for (const id of active) if (!enrolled.has(id)) notEnrolled++;
    let section: { sectionId: Id<"sections">; label: string; enrolled: number } | null = null;
    if (sectionId) {
      const s = await getInSchool(ctx, "sections", sectionId, "Section");
      section = { sectionId: s._id, label: s.displayName, enrolled: enrolledInSection(enrolled, s._id) };
    }
    return { academicYear: { academicYearId: year._id, name: year.name }, enrolled: enrolled.size, activeRecords: active.size, notEnrolled, section };
  },
});