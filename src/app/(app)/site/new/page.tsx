import { requireProfile, myProjectIds, NO_ID } from "@/lib/session";
import { RequirementForm } from "./RequirementForm";

export default async function NewRequirementPage() {
  const { supabase, profile } = await requireProfile(["site_engineer", "dgm", "project_head", "admin"]);
  const ids = profile.role === "admin" ? null : await myProjectIds(supabase, profile.id);
  let pq = supabase.from("projects").select("id, name").eq("is_active", true).order("name");
  if (ids) pq = pq.in("id", ids.length ? ids : [NO_ID]);
  const [{ data: projectRows }, { data: trades }] = await Promise.all([
    pq,
    supabase.from("trades").select("id, name").is("parent_id", null).order("sort_order"),
  ]);
  const projects = projectRows ?? [];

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
