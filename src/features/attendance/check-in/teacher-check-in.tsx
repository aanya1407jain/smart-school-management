"use client";
/**
 * Teacher → Check in. BASELINE screen (working, plain styling) — the UI owner
 * replaces the markup freely but keeps the flow and the hook calls:
 *   loading → unavailable | consent → ready (location + camera) → submitting → result
 * Data: useTeacherCheckIn() (./hooks.ts). Device helpers: ./device.ts.
 */
import { useEffect, useRef, useState } from "react";
import { Camera, CheckCircle2, Clock, MapPin, ShieldCheck, TriangleAlert, WifiOff, XCircle } from "lucide-react";
import { Badge, Button, Card, CardHeader, EmptyState, LoadingState, PageHeader, useToast } from "@/components/ui";
import { errorMessage } from "@/lib/convex/errors";
import { CONSENT_NOTICE, FLAG_LABEL, STATUS_LABEL, type CheckInResult, type MyCheckInAvailable } from "./contract";
import { compressSelfie, readLocation, type LocationError, type LocationReading } from "./device";
import { CHECK_IN_MOCK, useTeacherCheckIn } from "./hooks";

const LOCATION_HELP: Record<LocationError, string> = {
  denied: "Location permission is blocked. Allow location for this site (lock icon in the address bar), then try again.",
  unsupported: "This browser cannot share location. You can still check in; the principal will review it.",
  unavailable: "Could not get a location fix. Move near a window or outdoors and try again.",
  timeout: "Getting your location took too long. Try again.",
};
const time = (ms: number) => new Date(ms).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

export function TeacherCheckIn() {
  const { data, acceptConsent, submit, queued } = useTeacherCheckIn();
  return (
    <div className="mx-auto max-w-xl space-y-4" data-testid="teacher-check-in">
      <PageHeader title="Check in" description="Mark yourself present for today with your location and a quick photo." />
      {CHECK_IN_MOCK && <Badge tone="lavender">Mock data — not connected to the server</Badge>}
      {queued && (
        <Card className="p-4"><p className="flex items-center gap-2 text-sm"><WifiOff className="h-4 w-4" /> Your check-in from {time(queued.capturedAt)} is saved on this phone and will be sent when you are back online.</p></Card>
      )}
      {data === undefined ? <LoadingState variant="cards" /> :
        !data.available ? (
          <Card><EmptyState title={data.reason === "not_enabled" ? "Check-in is not turned on" : "Check-in is for teachers"}
            description={data.reason === "not_enabled" ? "Your principal has not set up teacher check-in yet." : "This account is not linked to a teacher record."} /></Card>
        ) : !data.consentGiven ? <Consent onAccept={acceptConsent} retentionDays={data.rules.selfieRetentionDays} />
          : data.today ? <Done today={data.today} />
            : <Capture rules={data.rules} onSubmit={submit} />}
    </div>
  );
}

function Consent({ onAccept, retentionDays }: { onAccept: () => Promise<void>; retentionDays: number }) {
  const [busy, setBusy] = useState(false);
  const { toast } = useToast();
  return (
    <Card data-testid="check-in-consent">
      <CardHeader title={CONSENT_NOTICE.title} description="Please read this once." />
      <div className="space-y-4 p-5 pt-2">
        <ul className="list-disc space-y-2 pl-5 text-sm text-ink-soft">
          {CONSENT_NOTICE.points.map((p) => <li key={p}>{p.replace("(normally 30)", `(${retentionDays} days)`)}</li>)}
        </ul>
        <Button loading={busy} onClick={async () => {
          setBusy(true);
          try { await onAccept(); } catch (e) { toast({ tone: "error", title: "Could not save", description: errorMessage(e) }); } finally { setBusy(false); }
        }}><ShieldCheck className="h-4 w-4" /> I understand, continue</Button>
      </div>
    </Card>
  );
}

function Capture({ rules, onSubmit }: { rules: MyCheckInAvailable["rules"]; onSubmit: (a: { location: LocationReading | null; selfie: Blob | null }) => Promise<CheckInResult> }) {
  const { toast } = useToast();
  const video = useRef<HTMLVideoElement>(null);
  const [camera, setCamera] = useState<"off" | "starting" | "on" | "blocked">("off");
  const [photo, setPhoto] = useState<{ blob: Blob; url: string } | null>(null);
  const [location, setLocation] = useState<LocationReading | null>(null);
  const [locError, setLocError] = useState<LocationError | null>(null);
  const [locating, setLocating] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<CheckInResult | null>(null);

  const locate = async () => {
    setLocating(true); setLocError(null);
    try { setLocation(await readLocation()); } catch (e) { setLocError(e as LocationError); } finally { setLocating(false); }
  };
  const startCamera = async () => {
    setCamera("starting");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: { ideal: 640 } }, audio: false });
      if (video.current) { video.current.srcObject = stream; await video.current.play(); }
      setCamera("on");
    } catch { setCamera("blocked"); }
  };
  const stopCamera = () => {
    (video.current?.srcObject as MediaStream | null)?.getTracks().forEach((t) => t.stop());
    setCamera("off");
  };
  useEffect(() => { void locate(); return stopCamera; }, []);
  const snap = async () => {
    if (!video.current) return;
    const blob = await compressSelfie(video.current);
    setPhoto({ blob, url: URL.createObjectURL(blob) });
    stopCamera();
  };
  const send = async () => {
    setBusy(true);
    try { setResult(await onSubmit({ location, selfie: photo?.blob ?? null })); }
    catch (e) { toast({ tone: "error", title: "Check-in failed", description: errorMessage(e) }); }
    finally { setBusy(false); }
  };

  if (result) {
    if (result.queued) return <Card className="p-6 text-center"><WifiOff className="mx-auto h-8 w-8" /><p className="mt-2 font-medium">Saved offline</p><p className="text-sm text-ink-muted">You are offline. We will send your check-in automatically when the internet is back.</p></Card>;
    return <Done today={{ ...result, checkedInAt: Date.now(), reviewNote: null }} />;
  }

  return (
    <Card data-testid="check-in-capture">
      <CardHeader title="Today's check-in" description={`Be within about ${rules.radiusM} m of school.${rules.selfieRequired ? " A photo is required." : ""}`} />
      <div className="space-y-5 p-5 pt-2">
        <section className="space-y-2">
          <p className="flex items-center gap-2 text-sm font-medium"><MapPin className="h-4 w-4" /> Location</p>
          {locating ? <p className="text-sm text-ink-muted">Finding your location…</p>
            : location ? <p className="text-sm text-ink-soft">Got it (accurate to about {Math.round(location.accuracyM)} m).</p>
              : locError ? <div className="space-y-2"><p className="text-sm text-plum">{LOCATION_HELP[locError]}</p><Button size="sm" variant="outline" onClick={locate}>Try again</Button></div>
                : null}
        </section>
        <section className="space-y-2">
          <p className="flex items-center gap-2 text-sm font-medium"><Camera className="h-4 w-4" /> Photo {rules.selfieRequired ? "" : "(optional)"}</p>
          <video ref={video} playsInline muted className={camera === "on" ? "w-full max-w-xs rounded-2xl -scale-x-100" : "hidden"} />
          {photo ? (
            <div className="flex items-end gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={photo.url} alt="Your check-in photo" className="h-32 w-32 rounded-2xl object-cover" />
              <div className="space-y-1"><p className="text-xs text-ink-muted">{Math.round(photo.blob.size / 1024)} KB</p><Button size="sm" variant="outline" onClick={() => { setPhoto(null); void startCamera(); }}>Retake</Button></div>
            </div>
          ) : camera === "on" ? <Button size="sm" onClick={snap}>Take photo</Button>
            : camera === "blocked" ? <div className="space-y-2"><p className="text-sm text-plum">Camera permission is blocked. Allow the camera for this site (lock icon in the address bar), then try again — or check in without a photo and the principal will review it.</p><Button size="sm" variant="outline" onClick={startCamera}>Try again</Button></div>
              : <Button size="sm" variant="outline" loading={camera === "starting"} onClick={startCamera}>Open camera</Button>}
        </section>
        <Button className="w-full" size="lg" loading={busy} disabled={locating} onClick={send}>Check in now</Button>
      </div>
    </Card>
  );
}

function Done({ today }: { today: { status: keyof typeof STATUS_LABEL; flags: (keyof typeof FLAG_LABEL)[]; checkedInAt: number; distanceM: number | null; reviewNote: string | null } }) {
  const icon = { ok: <CheckCircle2 className="h-10 w-10 text-pd-ok" />, approved: <CheckCircle2 className="h-10 w-10 text-pd-ok" />, flagged: <Clock className="h-10 w-10 text-pd-warning" />, rejected: <XCircle className="h-10 w-10 text-plum" /> }[today.status];
  return (
    <Card className="space-y-3 p-6 text-center" data-testid={`check-in-${today.status}`}>
      <div className="flex justify-center">{icon}</div>
      <p className="text-lg font-semibold">{STATUS_LABEL[today.status]}</p>
      <p className="text-sm text-ink-muted">at {time(today.checkedInAt)}{today.distanceM !== null ? ` · ${today.distanceM} m from school` : ""}</p>
      {today.status === "flagged" && (
        <div className="mx-auto max-w-sm rounded-2xl bg-pd-warning-soft p-3 text-left text-sm">
          <p className="flex items-center gap-2 font-medium"><TriangleAlert className="h-4 w-4" /> Your principal will review this check-in</p>
          <ul className="mt-1 list-disc pl-5">{today.flags.map((f) => <li key={f}>{FLAG_LABEL[f]}</li>)}</ul>
        </div>
      )}
      {today.reviewNote && <p className="text-sm">Principal&apos;s note: {today.reviewNote}</p>}
    </Card>
  );
}
