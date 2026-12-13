import { requireProfile } from "@/lib/session";
import { addProject } from "../actions";

const field = "h-11 rounded-lg border border-[#C9CCD1] bg-white px-3";

export default async function ProjectsPage({ searchParams }: PageProps<"/admin/projects">) {
  const { supabase } = await requireProfile(["admin"]);
  const sp = await searchParams;
  const [{ data: projects }, { data: heads }] = await Promise.all([
    supabase.from("projects").select("id, name, code, city, latitude, project_head_id, profiles!projects_project_head_id_fkey(full_name)").order("name"),
    supabase.from("profiles").select("id, full_name").eq("role", "project_head").eq("is_active", true).order("full_name"),
  ]);
  type P = { id: string; name: string; code: string | null; city: string | null; latitude: number | null; profiles: { full_name: string } | null };
  return (
    <div className="flex flex-col gap-5">
      <h1 className="text-2xl font-bold">Projects</h1>
      {sp.added && <p role="status" className="rounded-xl bg-[#E3F4E8] p-3 text-sm font-semibold text-[#14632F]">Project added.</p>}
      {sp.error && <p role="alert" className="rounded-xl bg-[#FCE8E8] p-3 text-sm font-semibold text-bad">Could not add project: {String(sp.error)}</p>}
      <form action={addProject} className="grid gap-3 rounded-xl border border-line bg-white p-4 sm:grid-cols-2 lg:grid-cols-4">
        <h2 className="font-semibold sm:col-span-2 lg:col-span-4">Add a project</h2>
        <label className="flex flex-col gap-1 text-sm font-semibold">Project name<input name="name" required className={field} /></label>
        <label className="flex flex-col gap-1 text-sm font-semibold">Code<input name="code" className={field} /></label>
        <label className="flex flex-col gap-1 text-sm font-semibold">City<input name="city" className={field} /></label>
        <label className="flex flex-col gap-1 text-sm font-semibold">State<input name="state" className={field} /></label>
        <label className="flex flex-col gap-1 text-sm font-semibold">Latitude<input name="latitude" inputMode="decimal" placeholder="e.g. 12.9010" className={field} /></label>
        <label className="flex flex-col gap-1 text-sm font-semibold">Longitude<input name="longitude" inputMode="decimal" placeholder="e.g. 80.2279" className={field} /></label>
        <label className="flex flex-col gap-1 text-sm font-semibold">Project Head
          <select name="project_head_id" className={field} defaultValue="">
            <option value="">Not set</option>
            {(heads ?? []).map((h) => <option key={h.id} value={h.id}>{h.full_name}</option>)}
          </select>
        </label>
        <button className="h-11 self-end rounded-lg bg-brand px-4 font-semibold text-white">Add project</button>
        <p className="text-xs text-muted sm:col-span-2 lg:col-span-4">Location is used to rank nearby contractors. Copy it from Google Maps (right-click the site, then click the numbers).</p>
      </form>
      <section className="overflow-x-auto rounded-xl border border-line bg-white">
        <table className="w-full text-sm">
          <thead className="text-left text-xs text-muted"><tr><th className="px-4 py-2">Project</th><th className="px-4 py-2">Code</th><th className="px-4 py-2">City</th><th className="px-4 py-2">Project Head</th><th className="px-4 py-2">Location</th></tr></thead>
          <tbody>
            {((projects ?? []) as unknown as P[]).map((p) => (
              <tr key={p.id} className="border-t border-[#EFEFEB]">
                <td className="px-4 py-3 font-semibold">{p.name}</td><td className="px-4 py-3">{p.code}</td><td className="px-4 py-3">{p.city}</td>
                <td className="px-4 py-3">{p.profiles?.full_name ?? "Not set"}</td>
                <td className="px-4 py-3">{p.latitude != null ? "Set" : <span className="text-warn">Missing</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
