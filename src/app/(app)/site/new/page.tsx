import { requireProfile } from "@/lib/session";
import { RequirementForm } from "./RequirementForm";

export default async function NewRequirementPage() {
  const { supabase, profile } = await requireProfile(["site_engineer", "dgm", "project_head", "management", "admin"]);
  const [{ data: memberships }, { data: trades }] = await Promise.all([
    supabase.from("project_members").select("projects(id, name, is_active)").eq("user_id", profile.id),
    supabase.from("trades").select("id, name").is("parent_id", null).order("sort_order"),
  ]);
  type Row = { projects: { id: string; name: string; is_active: boolean } | null };
  const projects = ((memberships ?? []) as unknown as Row[])
    .map((m) => m.projects)
    .filter((p): p is NonNullable<Row["projects"]> => !!p && p.is_active);

  if (projects.length === 0) {
    return <p className="rounded-xl bg-white p-4">You are not on any project yet. Ask the admin to add you to your site.</p>;
  }
  return (
    <div className="mx-auto max-w-xl">
      <h1 className="mb-4 text-2xl font-bold">Raise requirement</h1>
      <RequirementForm projects={projects} trades={trades ?? []} />
    </div>
  );
}
