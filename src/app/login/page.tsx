import Image from "next/image";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

async function signIn(formData: FormData) {
  "use server";
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: String(formData.get("email") ?? ""),
    password: String(formData.get("password") ?? ""),
  });
  if (error) redirect("/login?error=invalid");
  redirect("/");
}

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { error } = await searchParams;
  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center gap-6 p-6">
      <Image src="/brand/logo-full.png" alt="Jain Housing & Constructions Ltd." width={569} height={134} priority className="h-auto w-full" />
      <h1 className="text-xl font-bold">Manpower mobilisation</h1>
      <form action={signIn} className="flex flex-col gap-4">
        <label className="flex flex-col gap-1 text-sm font-semibold text-[#4A4F57]">
          Email
          <input name="email" type="email" required autoComplete="email" className="h-12 rounded-lg border border-[#C9CCD1] bg-white px-3 text-base font-normal" />
        </label>
        <label className="flex flex-col gap-1 text-sm font-semibold text-[#4A4F57]">
          Password
          <input name="password" type="password" required autoComplete="current-password" className="h-12 rounded-lg border border-[#C9CCD1] bg-white px-3 text-base font-normal" />
        </label>
        {error === "invalid" && <p className="text-sm text-bad">Email or password is wrong.</p>}
        {error === "no-profile" && <p className="text-sm text-bad">Your login has no role yet. Ask the admin to add you.</p>}
        <button className="h-12 rounded-xl bg-brand font-semibold text-white">Sign in</button>
      </form>
    </main>
  );
}

// Per-user pages: every request reads the session, so block on the server instead of prerendering.
export const instant = false;
