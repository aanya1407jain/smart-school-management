"use client";
/**
 * Teacher check-in — the only data hooks the screens use. Each hook has the
 * same shape in both modes:
 *   mock  → when the app runs without Convex (no NEXT_PUBLIC_CONVEX_URL), or
 *           NEXT_PUBLIC_MOCK_CHECKIN=1. Data from ./mock.ts.
 *   live  → Convex (convex/staffCheckIn.ts).
 * The mode is fixed at build time, so choosing the hook at module load is safe.
 */
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { isConvexConfigured } from "@/lib/convex/config";
import { useSchoolMutation, useSchoolQuery } from "@/lib/convex/membership";
import { todayISO } from "@/lib/utils/dates";
import type { CheckInDay, CheckInResult, CheckInSettings, MyCheckIn, OpenedSelfie, SaveCheckInSettingsArgs } from "./contract";
import { CONSENT_NOTICE } from "./contract";
import { blobToDataUrl, clearQueued, dataUrlToBlob, deviceRegion, isNetworkError, loadQueued, saveQueued, type DeviceRegion, type LocationReading, type QueuedCheckIn } from "./device";
import * as mock from "./mock";

export const CHECK_IN_MOCK = !isConvexConfigured || process.env.NEXT_PUBLIC_MOCK_CHECKIN === "1";

export type SubmitCheckIn = { location: LocationReading | null; selfie: Blob | null };

export type TeacherCheckInApi = {
  /** undefined while loading. */
  data: MyCheckIn | undefined;
  acceptConsent: () => Promise<void>;
  /** Uploads the selfie and checks in; with no network it saves the check-in to send later. */
  submit: (a: SubmitCheckIn) => Promise<CheckInResult>;
  /** A check-in saved offline on this device and not sent yet. */
  queued: QueuedCheckIn | null;
  mode: "mock" | "live";
};

export type CheckInReviewApi = {
  day: CheckInDay | undefined;
  review: (a: { checkInId: Id<"staffCheckIns">; decision: "approve" | "reject"; note?: string }) => Promise<unknown>;
  /** Get a photo to show full size. Each call is recorded in the audit log, so call it only when the principal opens a photo. */
  openSelfie: (checkInId: Id<"staffCheckIns">) => Promise<OpenedSelfie>;
};

export type CheckInSettingsApi = {
  settings: CheckInSettings | undefined;
  save: (a: SaveCheckInSettingsArgs) => Promise<CheckInSettings>;
};

// ------------------------------------------------------------ mock

const useMockStore = <T,>(read: () => T) => {
  // Re-read on every store change; the snapshot is a stable string key.
  const version = useSyncExternalStore(mock.subscribe, () => versionKey, () => 0);
  void version;
  return read();
};
let versionKey = 0;
mock.subscribe(() => { versionKey++; });

function useMockTeacherCheckIn(): TeacherCheckInApi {
  const data = useMockStore(mock.myCheckIn);
  return { data, acceptConsent: mock.acceptConsent, submit: mock.checkIn, queued: null, mode: "mock" };
}
function useMockCheckInReview(date: string): CheckInReviewApi {
  return { day: useMockStore(() => mock.checkInsByDate(date)), review: mock.reviewCheckIn, openSelfie: mock.openSelfie };
}
function useMockCheckInSettings(): CheckInSettingsApi {
  return { settings: useMockStore(mock.checkInSettings), save: mock.saveSettings };
}

// ------------------------------------------------------------ live

async function uploadSelfie(getUrl: () => Promise<string>, blob: Blob): Promise<Id<"_storage">> {
  const url = await getUrl();
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": blob.type || "image/jpeg" }, body: blob });
  if (!res.ok) throw new Error(`Photo upload failed (${res.status}).`);
  return ((await res.json()) as { storageId: Id<"_storage"> }).storageId;
}

function useLiveTeacherCheckIn(): TeacherCheckInApi {
  const data = useSchoolQuery(api.staffCheckIn.myCheckIn, { date: todayISO() });
  const consent = useSchoolMutation(api.staffCheckIn.acceptCheckInConsent);
  const uploadUrl = useSchoolMutation(api.staffCheckIn.checkInSelfieUploadUrl);
  const checkIn = useSchoolMutation(api.staffCheckIn.checkIn);
  const [queued, setQueued] = useState<QueuedCheckIn | null>(null);

  const send = useCallback(async (location: LocationReading | null, selfie: Blob | null, capturedAt?: number, device?: DeviceRegion) => {
    const selfieStorageId = selfie ? await uploadSelfie(() => uploadUrl({}), selfie) : undefined;
    return await checkIn({ location: location ?? undefined, selfieStorageId, clientTime: Date.now(), ...(capturedAt ? { capturedAt } : {}), ...(device ? { device } : {}) });
  }, [uploadUrl, checkIn]);

  // Send a check-in saved offline as soon as we are online.
  useEffect(() => {
    setQueued(loadQueued());
    const flush = async () => {
      const q = loadQueued();
      if (!q || !navigator.onLine) return;
      try {
        await send(q.location, q.selfieDataUrl ? await dataUrlToBlob(q.selfieDataUrl) : null, q.capturedAt, q.device);
        clearQueued();
      } catch (e) {
        // A refusal (already checked in, too old…) will not get better: drop it.
        if (!isNetworkError(e)) clearQueued();
      }
      setQueued(loadQueued());
    };
    void flush();
    window.addEventListener("online", flush);
    return () => window.removeEventListener("online", flush);
  }, [send]);

  const submit = useCallback(async ({ location, selfie }: SubmitCheckIn): Promise<CheckInResult> => {
    const capturedAt = Date.now();
    const device = deviceRegion(new Date(capturedAt));
    try {
      if (!navigator.onLine) throw new Error("offline");
      return await send(location, selfie, undefined, device);
    } catch (e) {
      if (!isNetworkError(e)) throw e;
      const q = { location, capturedAt, device, selfieDataUrl: selfie ? await blobToDataUrl(selfie) : null };
      saveQueued(q);
      setQueued(q);
      return { queued: true };
    }
  }, [send]);

  return {
    data,
    acceptConsent: async () => { await consent({ version: CONSENT_NOTICE.version }); },
    submit, queued, mode: "live",
  };
}

function useLiveCheckInReview(date: string): CheckInReviewApi {
  const open = useSchoolMutation(api.staffCheckIn.openCheckInSelfie);
  return {
    day: useSchoolQuery(api.staffCheckIn.checkInsByDate, { date }),
    review: useSchoolMutation(api.staffCheckIn.reviewCheckIn),
    openSelfie: useCallback((checkInId: Id<"staffCheckIns">) => open({ checkInId }), [open]),
  };
}
function useLiveCheckInSettings(): CheckInSettingsApi {
  return { settings: useSchoolQuery(api.staffCheckIn.checkInSettings, {}), save: useSchoolMutation(api.staffCheckIn.saveCheckInSettings) };
}

// ------------------------------------------------------------ exports

/** Teacher: today's check-in state, consent and submit. */
export const useTeacherCheckIn: () => TeacherCheckInApi = CHECK_IN_MOCK ? useMockTeacherCheckIn : useLiveTeacherCheckIn;
/** Principal/admin: everyone's check-ins on a date, and approve/reject. */
export const useCheckInReview: (date: string) => CheckInReviewApi = CHECK_IN_MOCK ? useMockCheckInReview : useLiveCheckInReview;
/** Principal/admin: school location, radius and selfie rules. */
export const useCheckInSettings: () => CheckInSettingsApi = CHECK_IN_MOCK ? useMockCheckInSettings : useLiveCheckInSettings;
