"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireProfile, type Role } from "@/lib/session";
import { createAdminClient } from "@/lib/supabase/admin";

const ROLES: Role[] = ["admin", "management", "project_head", "dgm", "site_engineer", "telecaller"];

export async function addUser(formData: FormData) {
  const { profile } = await requireProfile(["admin"]);
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const fullName = String(formData.get("full_name") ?? "").trim();
  const role = String(formData.get("role")) as Role;
  const projects = formData.getAll("project_id").map(String);
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || !fullName || !ROLES.includes(role)) redirect("/admin/users?error=input");

  const admin = createAdminClient();
  const { data: created, error } = await admin.auth.admin.createUser({ email, email_confirm: true, user_metadata: { full_name: fullName } });
  if (error || !created.user) redirect(`/admin/users?error=${encodeURIComponent(error?.message ?? "create")}`);
  const id = created.user.id;
  const { error: pErr } = await admin.from("profiles").insert({ id, org_id: profile.org_id, full_name: fullName, role, phone: String(formData.get("phone") ?? "") || null });
  if (pErr) {
    await admin.auth.admin.deleteUser(id);
    redirect(`/admin/users?error=${encodeURIComponent(pErr.message)}`);
  }
  if (projects.length) {
    // Only projects of the admin's own organisation.
    const { data: own } = await admin.from("projects").select("id").eq("org_id", profile.org_id).in("id", projects);
    if (own?.length) await admin.from("project_members").insert(own.map((p) => ({ project_id: p.id, user_id: id })));
  }
  revalidatePath("/admin/users");
  redirect("/admin/users?added=1");
}

export async function setUserProjects(formData: FormData) {
  const { supabase } = await requireProfile(["admin"]);
  const userId = String(formData.get("user_id"));
  const projects = formData.getAll("project_id").map(String);
  // RLS limits both statements to the admin's organisation.
  await supabase.from("project_members").delete().eq("user_id", userId);
  if (projects.length) await supabase.from("project_members").insert(projects.map((p) => ({ project_id: p, user_id: userId })));
  revalidatePath("/admin/users");
}

export async function setUserActive(formData: FormData) {
  const { supabase, profile } = await requireProfile(["admin"]);
  const userId = String(formData.get("user_id"));
  if (userId === profile.id) return; // an admin cannot lock themselves out
  await supabase.from("profiles").update({ is_active: formData.get("active") === "true" }).eq("id", userId);
  revalidatePath("/admin/users");
}

export async function addProject(formData: FormData) {
  const { supabase } = await requireProfile(["admin"]);
  const num = (k: string) => { const v = Number(formData.get(k)); return formData.get(k) && Number.isFinite(v) ? v : null; };
  const name = String(formData.get("name") ?? "").trim();
  if (!name) redirect("/admin/projects?error=name");
  const { error } = await supabase.from("projects").insert({
    name,
    code: String(formData.get("code") ?? "").trim() || null,
    city: String(formData.get("city") ?? "").trim() || null,
    state: String(formData.get("state") ?? "").trim() || null,
    latitude: num("latitude"),
    longitude: num("longitude"),
    project_head_id: String(formData.get("project_head_id") ?? "") || null,
  });
  if (error) redirect(`/admin/projects?error=${encodeURIComponent(error.message)}`);
  revalidatePath("/admin/projects");
  redirect("/admin/projects?added=1");
}
