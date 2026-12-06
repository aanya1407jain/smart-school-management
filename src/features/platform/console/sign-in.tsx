"use client";
/** /platform — operator sign-in (School code PLATFORM is implied) and first-password change. */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { AlertCircle, ShieldCheck } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { FormField, Input } from "@/components/ui/form";
import { LoadingState } from "@/components/ui/states";
import { PLATFORM_MOCK, usePlatformSession } from "../platform-api";
import { errorText } from "./shell";

function ErrorBox({ text }: { text: string }) {
  return <div role="alert" className="flex items-start gap-2.5 rounded-xl bg-blush px-3.5 py-3 text-[13px] text-plum ring-1 ring-inset ring-plum/15"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />{text}</div>;
}

export function PlatformSignIn() {
  const session = usePlatformSession();
  const router = useRouter();
  const [loginId, setLoginId] = useState("");
  const [password, setPassword] = useState("");
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [again, setAgain] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => { if (session.status === "signedIn") router.replace("/platform/schools"); }, [session.status, router]);

  async function onSignIn(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!loginId.trim() || !password) { setError("Enter your Login ID and password."); return; }
    setBusy(true);
    try { await session.signIn({ loginId, password }); } catch (err) { setError(errorText(err)); } finally { setBusy(false); }
  }

  async function onChange(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (next.length < 8) { setError("The new password must be at least 8 characters."); return; }
    if (next !== again) { setError("The two new passwords don't match."); return; }
    setBusy(true);
    try { await session.changePassword(current, next); } catch (err) { setError(errorText(err)); } finally { setBusy(false); }
  }

  let body;
  if (session.status === "loading" || session.status === "signedIn") body = <LoadingState variant="inline" />;
  else if (session.status === "notOperator") {
    body = (
      <div className="space-y-4">
        <ErrorBox text="This account is not a platform operator." />
        <p className="text-[14px] text-ink-muted">You&apos;re signed in with a school account. Sign out, then sign in with your operator Login ID.</p>
        <Button className="w-full" onClick={() => session.signOut()}>Sign out</Button>
      </div>
    );
  } else if (session.status === "passwordChangeRequired") {
    body = (
      <form noValidate onSubmit={onChange} className="space-y-4">
        <p className="text-[14px] text-ink-muted">Set your own password before you continue.</p>
        <FormField label="Temporary password" required><Input type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} className="h-11" /></FormField>
        <FormField label="New password" required hint="At least 8 characters with a letter, a number and a symbol."><Input type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} className="h-11" /></FormField>
        <FormField label="New password again" required><Input type="password" autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} className="h-11" /></FormField>
        {error && <ErrorBox text={error} />}
        <Button type="submit" size="lg" className="w-full" loading={busy}>Save password</Button>
        <button type="button" onClick={() => session.signOut()} className="w-full text-center text-[13px] text-ink-muted hover:text-ink">Sign out</button>
      </form>
    );
  } else {
    body = (
      <form noValidate onSubmit={onSignIn} className="space-y-4">
        <FormField label="Login ID" required><Input autoComplete="username" autoCapitalize="characters" spellCheck={false} placeholder="e.g. OPS-001" value={loginId} onChange={(e) => setLoginId(e.target.value)} className="h-11 text-[15px]" /></FormField>
        <FormField label="Password" required><Input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} className="h-11 text-[15px]" /></FormField>
        {error && <ErrorBox text={error} />}
        <Button type="submit" size="lg" className="w-full" loading={busy}>Sign in</Button>
        {PLATFORM_MOCK && <p className="rounded-lg bg-marigold-soft px-3 py-2 text-[12.5px] text-[#9A5B00]">Mock mode: sign in with OPS-001 and any password.</p>}
      </form>
    );
  }

  return (
    <main className="flex min-h-screen flex-col bg-bg px-5 pb-8 pt-[max(20px,env(safe-area-inset-top))]">
      <header className="mx-auto flex w-full max-w-[1200px] items-center justify-between">
        <Link href="/" className="rounded-lg"><Logo /></Link>
        <Link href="/login" className="text-[13px] font-medium text-ink-muted hover:text-ink">School sign-in</Link>
      </header>
      <div className="mx-auto flex w-full max-w-[420px] flex-1 flex-col justify-center py-10">
        <div className="rounded-[28px] bg-surface p-6 shadow-card sm:p-8">
          <span className="inline-flex items-center gap-2 rounded-full bg-ink px-3 py-1 text-[12px] font-semibold text-white"><ShieldCheck className="h-3.5 w-3.5 text-marigold" />Platform console</span>
          <h1 className="mt-5 text-[30px] font-semibold leading-[1.05] tracking-[-0.045em] text-ink">Operator sign-in<span className="text-marigold">.</span></h1>
          <p className="mt-2 text-[14px] text-ink-muted">For the Atrium team only. School staff sign in on the school page.</p>
          <div className="mt-7">{body}</div>
        </div>
        <p className="mt-4 text-center text-[12.5px] text-ink-muted">Every action here is recorded in the platform activity log.</p>
      </div>
    </main>
  );
}
