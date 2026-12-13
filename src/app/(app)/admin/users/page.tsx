import { requireProfile } from "@/lib/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { StatusPill } from "@/components/Progress";
import { addUser, setUserActive, setUserProjects } from "../actions";

const ROLE_LABELS: Record<string, string> = {
  admin: "Admin", management: "Management", project_head: "Project Head", dgm: "DGM", site_engineer: "Site Engineer", telecaller: "Telecaller",
};
const SITE_ROLES = ["project_head", "dgm", "site_engineer"];
const field = "h-11 rounded-lg border border-[#C9CCD1] bg-white px-3";

export default async function UsersPage({ searchParams }: PageProps<"/admin/users">) {
  const { supabase } = await requireProfile(["admin"]);
  const sp = await searchParams;
  const [{ data: profiles }, { data: projects }, { data: members }] = await Promise.all([
    supabase.from("profiles").select("id, full_name, role, is_active").order("full_name"),
    supabase.from("projects").select("id, name").eq("is_active", true).order("name"),
    supabase.from("project_members").select("project_id, user_id"),
  ]);
  // Emails live in Supabase Auth; read them with the server-only admin client.
  const emails = new Map<string, string>();
  try {
    const { data } = await createAdminClient().auth.admin.listUsers({ perPage: 1000 });
    data.users.forEach((u) => emails.set(u.id, u.email ?? ""));
  } catch { /* secret key missing: show names only */ }
  const memberOf = (uid: string) => new Set((members ?? []).filter((m) => m.user_id === uid).map((m) => m.project_id));

  return (
    <div className="flex flex-col gap-5">
      <h1 className="text-2xl font-bold">Users</h1>
      {sp.added && <p role="status" className="rounded-xl bg-[#E3F4E8] p-3 text-sm font-semibold text-[#14632F]">User added. They sign in with their email and a one-time code.</p>}
      {sp.error && <p role="alert" className="rounded-xl bg-[#FCE8E8] p-3 text-sm font-semibold text-bad">Could not add user: {String(sp.error)}</p>}

      <form action={addUser} className="grid gap-3 rounded-xl border border-line bg-white p-4 sm:grid-cols-2 lg:grid-cols-4">
        <h2 className="font-semibold sm:col-span-2 lg:col-span-4">Add a user</h2>
        <label className="flex flex-col gap-1 text-sm font-semibold">Full name<input name="full_name" required className={field} /></label>
        <label className="flex flex-col gap-1 text-sm font-semibold">Work email<input name="email" type="email" required className={field} /></label>
        <label className="flex flex-col gap-1 text-sm font-semibold">Mobile (optional)<input name="phone" inputMode="tel" className={field} /></label>
        <label className="flex flex-col gap-1 text-sm font-semibold">Role
          <select name="role" required className={field} defaultValue="site_engineer">
            {Object.entries(ROLE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </label>
        <fieldset className="sm:col-span-2 lg:col-span-4">
          <legend className="mb-1 text-sm font-semibold">Projects (for Project Heads, DGMs and Site Engineers)</legend>
          <div className="flex flex-wrap gap-3">
            {(projects ?? []).map((p) => <label key={p.id} className="flex items-center gap-2 text-sm"><input type="checkbox" name="project_id" value={p.id} />{p.name}</label>)}
            {!projects?.length && <span className="text-sm text-muted">No projects yet. Add one under Projects.</span>}
          </div>
        </fieldset>
        <button className="h-11 rounded-lg bg-brand px-4 font-semibold text-white sm:col-span-2 lg:col-span-1">Add user</button>
      </form>

      <section className="overflow-x-auto rounded-xl border border-line bg-white">
        <table className="w-full text-sm">
          <thead className="text-left text-xs text-muted"><tr><th className="px-4 py-2">Name</th><th className="px-4 py-2">Role</th><th className="px-4 py-2">Projects</th><th className="px-4 py-2">Status</th></tr></thead>
          <tbody>
            {(profiles ?? []).map((u) => {
              const mine = memberOf(u.id);
              return (
                <tr key={u.id} className="border-t border-[#EFEFEB] align-top">
                  <td className="px-4 py-3"><div className="font-semibold">{u.full_name}</div><div className="text-xs text-muted">{emails.get(u.id)}</div></td>
                  <td className="px-4 py-3">{ROLE_LABELS[u.role]}</td>
                  <td className="px-4 py-3">
                    {SITE_ROLES.includes(u.role) ? (
                      <form action={setUserProjects} className="flex flex-wrap items-center gap-3">
                        <input type="hidden" name="user_id" value={u.id} />
                        {(projects ?? []).map((p) => <label key={p.id} className="flex items-center gap-1"><input type="checkbox" name="project_id" value={p.id} defaultChecked={mine.has(p.id)} />{p.name}</label>)}
                        <button className="rounded-md border border-ink px-2 py-1 text-xs font-semibold">Save</button>
                      </form>
                    ) : <span className="text-muted">All (by role)</span>}
                  </td>
                  <td className="px-4 py-3">
                    <form action={setUserActive} className="flex items-center gap-2">
                      <input type="hidden" name="user_id" value={u.id} />
                      <input type="hidden" name="active" value={u.is_active ? "false" : "true"} />
                      <StatusPill tone={u.is_active ? "green" : "grey"}>{u.is_active ? "Active" : "Disabled"}</StatusPill>
                      <button className="text-xs underline">{u.is_active ? "Disable" : "Enable"}</button>
                    </form>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>
    </div>
  );
}
