"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase/client";
import { BASE } from "@/lib/base";
import { useAuth } from "@/components/Auth";
import { useQueryParam } from "@/lib/useData";

const field = "h-12 rounded-lg border border-[#C9CCD1] bg-white px-3 text-base font-normal";
const label = "flex flex-col gap-1 text-sm font-semibold text-[#4A4F57]";
const primary = "h-12 rounded-xl bg-brand font-semibold text-white disabled:opacity-60";

export default function LoginPage() {
  const router = useRouter();
  const auth = useAuth();
  const [step, setStep] = useState<"email" | "code" | "password">("email");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [ownError, setError] = useState<string | null>(null);
  const noProfile = useQueryParam("error") === "no-profile";
  const error = ownError ?? (noProfile ? "Your login has no active role. Ask the admin to invite you." : null);
  useEffect(() => { if (auth.status === "ready") router.replace("/"); }, [auth, router]);

  const run = async (fn: () => Promise<void>) => { setBusy(true); setError(null); try { await fn(); } finally { setBusy(false); } };

  const sendCode = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const addr = String(new FormData(e.currentTarget).get("email") ?? "").trim().toLowerCase();
    run(async () => {
      const { error } = await supabase().auth.signInWithOtp({ email: addr, options: { emailRedirectTo: `${window.location.origin}${BASE}/` } });
      if (error) setError(/invited/i.test(error.message) || /database error/i.test(error.message)
        ? "This email has not been invited. Ask your admin." : error.status === 429 ? "Too many attempts. Wait a minute and try again." : error.message);
      else { setEmail(addr); setStep("code"); }
    });
  };
  const verify = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const token = String(new FormData(e.currentTarget).get("code") ?? "").trim();
    run(async () => {
      const { error } = await supabase().auth.verifyOtp({ email, token, type: "email" });
      if (error) setError("That code is wrong or has expired. Try again or request a new one.");
    });
  };
  const withPassword = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    run(async () => {
      const { error } = await supabase().auth.signInWithPassword({ email: String(f.get("email")), password: String(f.get("password")) });
      if (error) setError("Email or password is wrong.");
    });
  };

  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center gap-6 p-6">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`${BASE}/brand/logo-full.png`} alt="Jain Housing & Constructions Ltd." width={569} height={134} className="h-auto w-full" />
      <h1 className="text-xl font-bold">Manpower mobilisation</h1>
      {error && <p role="alert" className="text-sm font-semibold text-bad">{error}</p>}

      {step === "email" && (
        <form onSubmit={sendCode} className="flex flex-col gap-4">
          <label className={label}>Work email<input name="email" type="email" required autoComplete="email" className={field} /></label>
          <button disabled={busy} className={primary}>{busy ? "Sending…" : "Email me a sign-in code"}</button>
          <button type="button" onClick={() => setStep("password")} className="text-sm text-muted underline">Sign in with a password instead</button>
        </form>
      )}
      {step === "code" && (
        <form onSubmit={verify} className="flex flex-col gap-4">
          <p className="text-sm">We sent a code to <b>{email}</b>. Enter it below, or tap the link in the email.</p>
          <label className={label}>Code<input name="code" inputMode="numeric" autoComplete="one-time-code" required maxLength={10} className={`${field} text-center text-2xl tracking-widest`} /></label>
          <button disabled={busy} className={primary}>Sign in</button>
          <button type="button" onClick={() => setStep("email")} className="text-sm text-muted underline">Use a different email</button>
        </form>
      )}
      {step === "password" && (
        <form onSubmit={withPassword} className="flex flex-col gap-4">
          <label className={label}>Email<input name="email" type="email" required autoComplete="email" className={field} /></label>
          <label className={label}>Password<input name="password" type="password" required autoComplete="current-password" className={field} /></label>
          <button disabled={busy} className={primary}>Sign in</button>
          <button type="button" onClick={() => setStep("email")} className="text-sm text-muted underline">Email me a code instead</button>
        </form>
      )}
    </main>
  );
}
