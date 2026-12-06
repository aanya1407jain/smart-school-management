/**
 * Every table that holds one school's records (a `schoolId` field), for the
 * platform console's export and delete. tests/convex/platform.test.ts checks
 * this list against convex/schema.ts, so a new school table cannot be
 * forgotten.
 *
 * Not here: `schools` (exported first, kept as a tombstone on delete),
 * platform tables that only reference a school (`schoolExports`,
 * `platformAuditLogs`, `leads`), and `credentialOtps` (one-time-code hashes:
 * purged on delete, never exported).
 */
export const EXPORT_TABLES = [
  "schoolSettings", "schoolModules", "schoolMemberships", "academicYears", "classes", "sections", "subjects",
  "classSubjects", "teachers", "staffAttendance", "leaveRequests", "staffCheckInSettings", "staffCheckIns",
  "staffCheckInConsents", "students", "admissionRegisterFields", "admissionRegisterValues", "transferCertificates",
  "promotionRuns", "studentAchievements", "guardians", "guardianLinks", "enrollments", "rollNumberHistory", "teacherAssignments",
  "attendanceSessions", "attendanceRecords", "feeStructures", "studentFees", "feeConcessions", "feePayments",
  "receipts", "exams", "examSubjects", "marks", "results", "periods", "timetableEntries", "homework",
  "homeworkSubmissions", "notices", "events", "notifications", "counters", "bulkAccountJobs", "bulkAccountJobItems",
  "auditLogs", "files",
] as const;

export const NOT_EXPORTED_SCHOOL_TABLES = ["credentialOtps"] as const;
export const SCHOOL_REFERENCE_TABLES = ["schoolExports", "platformAuditLogs", "leads"] as const;

/** Deleted in this order (memberships last, so accounts are removed after everything that points at them). */
export const PURGE_TABLES = [
  ...EXPORT_TABLES.filter((t) => t !== "schoolMemberships"),
  ...NOT_EXPORTED_SCHOOL_TABLES,
  "schoolMemberships",
] as const;
