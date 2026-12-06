"use client";
/**
 * Settings → School logo. The principal (settings:manage) picks an image; it
 * is uploaded straight to Convex storage (files.generateUploadUrl) and set
 * with schools.setLogo, which checks type and size again and deletes the old
 * logo. The new logo appears everywhere at once (sidebar, login, receipts)
 * because the session query is reactive.
 */
import { useRef, useState } from "react";
import { ImageUp, Loader2, Trash2 } from "lucide-react";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { useSchoolMutation } from "@/lib/convex/membership";
import { errorMessage } from "@/lib/convex/errors";
import { useSession } from "@/features/auth/session-provider";
import { Button, ConfirmDialog, useToast } from "@/components/ui";
import { SchoolLogo } from "@/components/brand/school-logo";

const TYPES = ["image/png", "image/jpeg", "image/webp"];
const MAX_BYTES = 2 * 1024 * 1024;

export function SchoolLogoUpload({ live }: { live: boolean }) {
  const { viewer } = useSession();
  const { toast } = useToast();
  const input = useRef<HTMLInputElement>(null);
  const generateUploadUrl = useSchoolMutation(api.files.generateUploadUrl);
  const setLogo = useSchoolMutation(api.schools.setLogo);
  const removeLogo = useSchoolMutation(api.schools.removeLogo);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);
  const logoUrl = preview ?? (live ? viewer?.school.logoUrl ?? null : null);

  const pick = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    if (!TYPES.includes(file.type)) return setError("Choose a PNG, JPEG or WebP image.");
    if (file.size > MAX_BYTES) return setError("The image can be at most 2 MB.");
    setBusy(true);
    const local = URL.createObjectURL(file);
    setPreview(local);
    try {
      const url = await generateUploadUrl({});
      const res = await fetch(url, { method: "POST", headers: { "Content-Type": file.type }, body: file });
      if (!res.ok) throw new Error("The upload did not complete. Please try again.");
      const { storageId } = (await res.json()) as { storageId: Id<"_storage"> };
      const result = await setLogo({ storageId });
      if (!result.ok) throw new Error(result.error);
      toast({ title: "School logo updated" });
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setPreview(null);
      URL.revokeObjectURL(local);
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  };

  return (
    <div className="flex flex-col gap-4 sm:col-span-2 sm:flex-row sm:items-center">
      <button
        type="button"
        disabled={!live || busy}
        onClick={() => input.current?.click()}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => { e.preventDefault(); if (live && !busy) void pick(e.dataTransfer.files[0]); }}
        className="group relative grid h-28 w-28 shrink-0 place-items-center rounded-[24px] border-2 border-dashed border-line bg-bg transition-colors hover:border-brand-500/60 hover:bg-brand-50/50 disabled:cursor-not-allowed disabled:hover:border-line disabled:hover:bg-bg"
        aria-label="Choose a new school logo"
      >
        <SchoolLogo url={logoUrl} size={76} label={`${viewer?.school.name ?? "School"} logo`} className="transition-transform duration-200 group-hover:scale-105" />
        {busy && <span className="absolute inset-0 grid place-items-center rounded-[22px] bg-surface/70"><Loader2 className="h-6 w-6 animate-spin text-brand-700" /></span>}
      </button>
      <div className="min-w-0">
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" disabled={!live || busy} onClick={() => input.current?.click()}><ImageUp className="h-4 w-4" /> {logoUrl ? "Change logo" : "Upload logo"}</Button>
          {live && viewer?.school.logoUrl && <Button variant="ghost" disabled={busy} onClick={() => setConfirmRemove(true)}><Trash2 className="h-4 w-4" /> Remove</Button>}
        </div>
        <p className="mt-1.5 text-[12.5px] text-ink-muted">
          {live ? "PNG, JPEG or WebP, up to 2 MB. A square image works best. Click the box or drop an image on it." : "Logo upload works for live schools. The demo school uses the default crest."}
        </p>
        {error && <p role="alert" className="mt-1.5 text-[13px] text-plum">{error}</p>}
      </div>
      <input ref={input} type="file" accept={TYPES.join(",")} className="hidden" onChange={(e) => void pick(e.target.files?.[0])} />
      <ConfirmDialog
        open={confirmRemove}
        onOpenChange={setConfirmRemove}
        title="Remove the school logo?"
        description="The default crest will be shown instead. You can upload a logo again any time."
        confirmLabel="Remove logo"
        tone="danger"
        onConfirm={async () => {
          setConfirmRemove(false);
          try { await removeLogo({}); toast({ title: "School logo removed" }); } catch (e) { setError(errorMessage(e)); }
        }}
      />
    </div>
  );
}
