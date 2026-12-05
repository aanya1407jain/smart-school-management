"use client";
/**
 * Public website hooks (contract: docs/contracts/MARKETING_SITE.md §11).
 *
 *   const { submit } = useLeadForm();   // Request a free trial / Book a demo form
 *   const modules    = usePublicModules(); // [{ key, label, description }] | undefined
 *   const trial      = useTrialFacts();    // { trialDays, readOnlyDaysAfterTrial } | undefined
 *
 * submit() resolves { ok: true } or throws LeadFormError:
 *   code "INVALID_INPUT" (with .field) | "RATE_LIMITED" | "UNAVAILABLE"; .message is ready to show.
 * Render a hidden, empty `website` input and pass its value as `website` (spam trap).
 *
 * Modes: live → convex/leads.ts + convex/site.ts. mock → NEXT_PUBLIC_MOCK_SITE=1
 * or no Convex URL: resolves after 600 ms; email fail@example.com throws UNAVAILABLE,
 * limit@example.com throws RATE_LIMITED.
 */
import { useCallback } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "@convex/_generated/api";
import { MODULE_KEYS, MODULES, type ModuleKey } from "@convex/core/modules";
import { READ_ONLY_GRACE_DAYS, TRIAL_DEFAULT_DAYS } from "@convex/model/schoolLifecycle";
import { isConvexConfigured } from "@/lib/convex/config";

export const SITE_MOCK = !isConvexConfigured || process.env.NEXT_PUBLIC_MOCK_SITE === "1";

export type StudentBand = "lt300" | "300_1000" | "1000_3000" | "gt3000";
export const STUDENT_BANDS: { value: StudentBand; label: string }[] = [
  { value: "lt300", label: "Under 300" },
  { value: "300_1000", label: "300–1,000" },
  { value: "1000_3000", label: "1,000–3,000" },
  { value: "gt3000", label: "Over 3,000" },
];
export const LEAD_ROLES = ["Principal", "Owner / Trustee", "Administrator", "Teacher", "Other"] as const;

export type LeadInput = {
  kind: "trial" | "demo";
  name: string; role: string; schoolName: string; city: string; state: string;
  studentBand: StudentBand; phone: string; email: string;
  modules?: ModuleKey[]; message?: string;
  /** The hidden spam-trap input's value (normally ""). */
  website?: string;
};

export class LeadFormError extends Error {
  constructor(public code: "INVALID_INPUT" | "RATE_LIMITED" | "UNAVAILABLE", message: string, public field?: string) { super(message); }
}

function toLeadError(e: unknown): LeadFormError {
  const data = (e as { data?: { code?: string; message?: string; fields?: Record<string, string> } } | null)?.data;
  if (data?.code === "INVALID_ARGUMENT") return new LeadFormError("INVALID_INPUT", data.message ?? "Please check the form.", Object.keys(data.fields ?? {})[0]);
  if (data?.code === "RATE_LIMITED") return new LeadFormError("RATE_LIMITED", data.message ?? "Please try again later.");
  return new LeadFormError("UNAVAILABLE", "We couldn't send your request. Please try again in a few minutes.");
}

function useLiveLeadForm() {
  const submitLead = useMutation(api.leads.submit);
  return {
    submit: useCallback(async (a: LeadInput) => {
      try {
        return await submitLead({ ...a, modules: a.modules ?? [] });
      } catch (e) {
        throw toLeadError(e);
      }
    }, [submitLead]),
  };
}

function useMockLeadForm() {
  return {
    submit: useCallback(async (a: LeadInput) => {
      await new Promise((r) => setTimeout(r, 600));
      const email = a.email.trim().toLowerCase();
      if (email === "fail@example.com") throw new LeadFormError("UNAVAILABLE", "We couldn't send your request. Please try again in a few minutes.");
      if (email === "limit@example.com") throw new LeadFormError("RATE_LIMITED", "We already have your request — our team will contact you soon.");
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) throw new LeadFormError("INVALID_INPUT", "Enter a valid email address.", "email");
      if (!/^(\+91|0)?[6-9]\d{9}$/.test(a.phone.replace(/[\s\-()]/g, ""))) throw new LeadFormError("INVALID_INPUT", "Enter a 10-digit Indian mobile number.", "phone");
      return { ok: true as const };
    }, []),
  };
}

const CATALOGUE = MODULE_KEYS.map((key) => ({ key, label: MODULES[key].label, description: MODULES[key].description }));

export const useLeadForm: () => { submit: (a: LeadInput) => Promise<{ ok: true }> } = SITE_MOCK ? useMockLeadForm : useLiveLeadForm;

export const usePublicModules: () => { key: ModuleKey; label: string; description: string }[] | undefined = SITE_MOCK
  ? () => CATALOGUE
  : () => useQuery(api.site.modules, {});

export const useTrialFacts: () => { trialDays: number; readOnlyDaysAfterTrial: number } | undefined = SITE_MOCK
  ? () => ({ trialDays: TRIAL_DEFAULT_DAYS, readOnlyDaysAfterTrial: READ_ONLY_GRACE_DAYS })
  : () => useQuery(api.site.trialFacts, {});
