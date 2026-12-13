"use client";

import { useState } from "react";
import { Shell, Notice } from "@/components/Shell";
import { StatusPill } from "@/components/Progress";
import { ProjectPicker, type PickProject } from "@/components/ProjectPicker";
import { supabase } from "@/lib/supabase/client";
import { useData, must } from "@/lib/useData";
import type { Profile, Role } from "@/components/Auth";

const ROLE_LABELS: Record<Role, string> = {
  admin: "Admin", management: "Management (view only)", project_head: "Project Head", dgm: "DGM", site_engineer: "Site Engineer", telecaller: "Telecaller",
};
const SITE_ROLES: Role[] = ["project_head", "dgm", "site_engineer"];
const field = "h-11 rounded-lg border border-[#C9CCD1] bg-white px-3";

type User = { id: string; full_name: string; role: Role; is_active: boolean };
type Invite = { id: string; email: string; full_name: string; role: Role; project_ids: string[]; accepted_at: string | null };
type Proj = PickProject & { entities: { code: string } | null };

function Users({ me }: { me: Profile }) {
  const [msg, setMsg] = useState<{ tone: "ok" | "bad"; text: string } | null>(null);
  const [form, setForm] = useState({ full_name: "", email: "", phone: "", role: "site_engineer" as Role });
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [editing, setEditing] = useState<{ kind: "user" | "invite"; id: string; ids: Set<string> } | null>(null);
  const [busy, setBusy] = useState(false);

  const { data, error, reload } = useData(async () => {
    const sb = supabase();
    const [u, i, p, m, e] = await Promise.all([
      sb.from("profiles").select("id, full_name, role, is_active").order("full_name"),
      sb.from("invitations").select("id, email, full_name, role, project_ids, accepted_at").is("accepted_at", null).order("created_at", { ascending: false }),
      sb.from("projects").select("id, name, city, entities(code)").neq("status", "completed").order("name"),
      sb.from("project_members").select("project_id, user_id"),
      sb.rpc("admin_user_emails"),
    ]);
    const projects = (must(p) as unknown as Proj[]).map((x) => ({ id: x.id, name: x.name, city: x.city, entity: x.entities?.code ?? null }))
      .sort((a, b) => (a.entity ?? "~").localeCompare(b.entity ?? "~") || a.name.localeCompare(b.name));
    const members = new Map<string, Set<string>>();
    for (const r of must(m) as { project_id: string; user_id: string }[]) members.set(r.user_id, (members.get(r.user_id) ?? new Set()).add(r.project_id));
    const emails = new Map((must(e) as { id: string; email: string; last_sign_in_at: string | null }[]).map((x) => [x.id, x]));
    return { users: must(u) as User[], invites: must(i) as Invite[], projects, members, emails };
  }, []);
  const projName = (id: string) => data?.projects.find((p) => p.id === id)?.name;

  const invite = async (e: React.FormEvent) => {
    e.preventDefault();
    const email = form.email.trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return setMsg({ tone: "bad", text: "Enter a valid email." });
    setBusy(true);
    const { error } = await supabase().from("invitations").insert({
      email, full_name: form.full_name.trim(), role: form.role, phone: form.phone.trim() || null,
      project_ids: SITE_ROLES.includes(form.role) ? [...picked] : [], invited_by: me.id,
    });
    setBusy(false);
    if (error) return setMsg({ tone: "bad", text: error.message.includes("invitations_email_uq") ? "This email is already invited." : error.message });
    setMsg({ tone: "ok", text: `Invited ${email}. Ask them to open the app and sign in with this email; they will get a one-time code.` });
    setForm({ full_name: "", email: "", phone: "", role: "site_engineer" }); setPicked(new Set());
    reload();
  };

  const saveProjects = async () => {
    if (!editing) return;
    const sb = supabase();
    let err: { message: string } | null = null;
    if (editing.kind === "invite") {
      err = (await sb.from("invitations").update({ project_ids: [...editing.ids] }).eq("id", editing.id)).error;
    } else {
      const before = data?.members.get(editing.id) ?? new Set<string>();
      const add = [...editing.ids].filter((x) => !before.has(x)), del = [...before].filter((x) => !editing.ids.has(x));
      if (del.length) err = (await sb.from("project_members").delete().eq("user_id", editing.id).in("project_id", del)).error;
      if (!err && add.length) err = (await sb.from("project_members").insert(add.map((p) => ({ project_id: p, user_id: editing.id })))).error;
    }
    setMsg(err ? { tone: "bad", text: err.message } : { tone: "ok", text: "Projects saved." });
    setEditing(null); reload();
  };

  const setActive = async (u: User) => {
    if (u.id === me.id) return setMsg({ tone: "bad", text: "You cannot disable your own login." });
    const { error } = await supabase().from("profiles").update({ is_active: !u.is_active }).eq("id", u.id);
    setMsg(error ? { tone: "bad", text: error.message } : { tone: "ok", text: `${u.full_name} ${u.is_active ? "disabled" : "enabled"}.` });
    reload();
  };

  const cancelInvite = async (i: Invite) => {
    const { error } = await supabase().from("invitations").delete().eq("id", i.id);
    setMsg(error ? { tone: "bad", text: error.message } : { tone: "ok", text: `Invitation for ${i.email} cancelled.` });
    reload();
  };

  const projectCell = (kind: "user" | "invite", id: string, role: Role, ids: Set<string>) => {
    if (!SITE_ROLES.includes(role)) return <span className="text-muted">All projects (by role)</span>;
    if (editing?.kind === kind && editing.id === id && data) return (
      <div className="flex min-w-72 flex-col gap-2">
        <ProjectPicker projects={data.projects} value={editing.ids} onChange={(v) => setEditing({ ...editing, ids: v })} />
        <div className="flex gap-2"><button onClick={saveProjects} className="rounded-md bg-ink px-3 py-1 text-xs font-semibold text-white">Save</button><button onClick={() => setEditing(null)} className="text-xs underline">Cancel</button></div>
      </div>
    );
    return (
      <div className="flex flex-wrap items-center gap-1">
        {[...ids].map((p) => projName(p)).filter(Boolean).map((n) => <span key={n} className="rounded bg-paper px-2 py-0.5 text-xs">{n}</span>)}
        {ids.size === 0 && <span className="text-xs text-warn">No project yet</span>}
        <button onClick={() => setEditing({ kind, id, ids: new Set(ids) })} className="text-xs underline">Edit</button>
      </div>
    );
  };

  if (error) return <Notice tone="bad">{error}</Notice>;
  return (
    <div className="flex flex-col gap-5">
      <h1 className="text-2xl font-bold">Users</h1>
      {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}

      <form onSubmit={invite} className="grid gap-3 rounded-xl border border-line bg-white p-4 sm:grid-cols-2 lg:grid-cols-4">
        <h2 className="font-semibold sm:col-span-2 lg:col-span-4">Invite a user <span className="text-sm font-normal text-muted">Only invited emails can sign in.</span></h2>
        <label className="flex flex-col gap-1 text-sm font-semibold">Full name<input value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} required className={field} /></label>
        <label className="flex flex-col gap-1 text-sm font-semibold">Work email<input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required className={field} /></label>
        <label className="flex flex-col gap-1 text-sm font-semibold">Mobile (optional)<input inputMode="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className={field} /></label>
        <label className="flex flex-col gap-1 text-sm font-semibold">Role
          <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as Role })} className={field}>
            {Object.entries(ROLE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </label>
        {SITE_ROLES.includes(form.role) && data && (
          <fieldset className="sm:col-span-2 lg:col-span-4">
            <legend className="mb-1 text-sm font-semibold">Projects this person works on ({picked.size} chosen)</legend>
            <ProjectPicker projects={data.projects} value={picked} onChange={setPicked} />
          </fieldset>
        )}
        <button disabled={busy} className="h-11 rounded-lg bg-brand px-4 font-semibold text-white disabled:opacity-60 sm:col-span-2 lg:col-span-1">{busy ? "Inviting…" : "Invite"}</button>
      </form>

      {data && data.invites.length > 0 && (
        <section className="overflow-x-auto rounded-xl border border-line bg-white">
          <h2 className="border-b border-line px-4 py-3 font-semibold">Invited, not signed in yet ({data.invites.length})</h2>
          <table className="w-full text-sm"><tbody>
            {data.invites.map((i) => (
              <tr key={i.id} className="border-t border-[#EFEFEB] align-top">
                <td className="px-4 py-3"><div className="font-semibold">{i.full_name}</div><div className="text-xs text-muted">{i.email}</div></td>
                <td className="px-4 py-3">{ROLE_LABELS[i.role]}</td>
                <td className="px-4 py-3">{projectCell("invite", i.id, i.role, new Set(i.project_ids))}</td>
                <td className="px-4 py-3"><button onClick={() => cancelInvite(i)} className="text-xs text-bad underline">Cancel invite</button></td>
              </tr>
            ))}
          </tbody></table>
        </section>
      )}

      <section className="overflow-x-auto rounded-xl border border-line bg-white">
        <h2 className="border-b border-line px-4 py-3 font-semibold">Users ({data?.users.length ?? "…"})</h2>
        <table className="w-full text-sm">
          <thead className="text-left text-xs text-muted"><tr><th className="px-4 py-2">Name</th><th className="px-4 py-2">Role</th><th className="px-4 py-2">Projects</th><th className="px-4 py-2">Status</th></tr></thead>
          <tbody>
            {data?.users.map((u) => {
              const em = data.emails.get(u.id);
              return (
                <tr key={u.id} className="border-t border-[#EFEFEB] align-top">
                  <td className="px-4 py-3"><div className="font-semibold">{u.full_name}</div><div className="text-xs text-muted">{em?.email}{em?.last_sign_in_at ? "" : " · never signed in"}</div></td>
                  <td className="px-4 py-3">{ROLE_LABELS[u.role]}</td>
                  <td className="px-4 py-3">{projectCell("user", u.id, u.role, data.members.get(u.id) ?? new Set())}</td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <StatusPill tone={u.is_active ? "green" : "grey"}>{u.is_active ? "Active" : "Disabled"}</StatusPill>
                      {u.id !== me.id && <button onClick={() => setActive(u)} className="text-xs underline">{u.is_active ? "Disable" : "Enable"}</button>}
                    </div>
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

export default function Page() {
  return <Shell roles={["admin"]}>{(p) => <Users me={p} />}</Shell>;
}
