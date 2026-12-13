import Image from "next/image";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

async function sendCode(formData: FormData) {
  "use server";
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const h = await headers();
  const origin = `${h.get("x-forwarded-proto") ?? "https"}://${h.get("host")}`;
  const supabase = await createClient();
  // shouldCreateUser: false -> only people the admin has added can sign in.
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: { shouldCreateUser: false, emailRedirectTo: `${origin}/auth/callback` },
  });
  if (error) redirect(`/login?error=${error.status === 429 ? "rate" : "unknown-email"}`);
  redirect(`/login?step=code&email=${encodeURIComponent(email)}`);
}

async function verifyCode(formData: FormData) {
  "use server";
  const email = String(formData.get("email") ?? "");
  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp({ email, token: String(formData.get("code") ?? "").trim(), type: "email" });
  if (error) redirect(`/login?step=code&email=${encodeURIComponent(email)}&error=code`);
  redirect("/");
}

async function signInWithPassword(formData: FormData) {
  "use server";
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: String(formData.get("email") ?? ""),
    password: String(formData.get("password") ?? ""),
  });
  if (error) redirect("/login?mode=password&error=invalid");
  redirect("/");
}

const MESSAGES: Record<string, string> = {
  "unknown-email": "We could not send a code to that email. Ask the admin to add you.",
  rate: "Too many attempts. Wait a minute and try again.",
  code: "That code is wrong or has expired. Try again or request a new one.",
  invalid: "Email or password is wrong.",
  link: "That sign-in link has expired. Request a new code.",
  "no-profile": "Your login has no role yet. Ask the admin to add you.",
};

const field = "h-12 rounded-lg border border-[#C9CCD1] bg-white px-3 text-base font-normal";
const label = "flex flex-col gap-1 text-sm font-semibold text-[#4A4F57]";

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const sp = await searchParams;
  const step = sp.step === "code" ? "code" : sp.mode === "password" ? "password" : "email";
  const email = typeof sp.email === "string" ? sp.email : "";
  const error = typeof sp.error === "string" ? MESSAGES[sp.error] : undefined;
  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center gap-6 p-6">
      <Image src="/brand/logo-full.png" alt="Jain Housing & Constructions Ltd." width={569} height={134} priority className="h-auto w-full" />
      <h1 className="text-xl font-bold">Manpower mobilisation</h1>
      {error && <p role="alert" className="text-sm font-semibold text-bad">{error}</p>}

      {step === "email" && (
        <form action={sendCode} className="flex flex-col gap-4">
          <label className={label}>Work email<input name="email" type="email" required autoComplete="email" className={field} /></label>
          <button className="h-12 rounded-xl bg-brand font-semibold text-white">Email me a sign-in code</button>
          <a href="/login?mode=password" className="text-center text-sm text-muted underline">Sign in with a password instead</a>
        </form>
      )}

      {step === "code" && (
        <form action={verifyCode} className="flex flex-col gap-4">
          <p className="text-sm">We sent a code to <b>{email}</b>. Enter it below, or tap the link in the email.</p>
          <input type="hidden" name="email" value={email} />
          <label className={label}>Code<input name="code" inputMode="numeric" autoComplete="one-time-code" required maxLength={10} className={`${field} text-center text-2xl tracking-widest`} /></label>
          <button className="h-12 rounded-xl bg-brand font-semibold text-white">Sign in</button>
          <a href="/login" className="text-center text-sm text-muted underline">Use a different email</a>
        </form>
      )}

      {step === "password" && (
        <form action={signInWithPassword} className="flex flex-col gap-4">
          <label className={label}>Email<input name="email" type="email" required autoComplete="email" className={field} /></label>
          <label className={label}>Password<input name="password" type="password" required autoComplete="current-password" className={field} /></label>
          <button className="h-12 rounded-xl bg-brand font-semibold text-white">Sign in</button>
          <a href="/login" className="text-center text-sm text-muted underline">Email me a code instead</a>
        </form>
      )}
    </main>
  );
}

// Per-user pages: every request reads the session, so block on the server instead of prerendering.
export const instant = false;
