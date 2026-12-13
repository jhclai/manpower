import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type Role = "management" | "project_head" | "dgm" | "site_engineer" | "telecaller" | "admin";
export type Profile = { id: string; org_id: string; full_name: string; role: Role };

/** Returns the signed-in user's profile, or sends them to /login. Call in every page and action. */
export async function requireProfile(allowed?: Role[]) {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect("/login");
  const { data: profile } = await supabase
    .from("profiles")
    .select("id, org_id, full_name, role")
    .eq("id", auth.user.id)
    .single<Profile>();
  if (!profile) redirect("/login?error=no-profile");
  if (allowed && !allowed.includes(profile.role)) redirect("/");
  return { supabase, profile };
}

export const HOME_BY_ROLE: Record<Role, string> = {
  site_engineer: "/site",
  dgm: "/site",
  project_head: "/approvals",
  telecaller: "/queue",
  management: "/dashboard",
  admin: "/admin/users",
};

/** Projects the user works on: member of, or named Project Head. */
export async function myProjectIds(supabase: Awaited<ReturnType<typeof requireProfile>>["supabase"], userId: string) {
  const [{ data: m }, { data: h }] = await Promise.all([
    supabase.from("project_members").select("project_id").eq("user_id", userId),
    supabase.from("projects").select("id").eq("project_head_id", userId),
  ]);
  return [...new Set([...(m ?? []).map((x) => x.project_id as string), ...(h ?? []).map((x) => x.id as string)])];
}

/** Placeholder id so `.in()` with an empty list matches nothing. */
export const NO_ID = "00000000-0000-0000-0000-000000000000";
