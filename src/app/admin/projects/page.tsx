"use client";

import { useState } from "react";
import { Shell, Notice } from "@/components/Shell";
import { supabase } from "@/lib/supabase/client";
import { useData, must } from "@/lib/useData";
import { PROJECT_STATUS } from "@/lib/projects";

type Entity = { id: string; code: string; name: string | null };
type P = { id: string; name: string; code: string | null; city: string | null; status: string; entity_id: string | null;
  latitude: number | null; longitude: number | null; project_head_id: string | null };
const field = "h-10 rounded-lg border border-[#C9CCD1] bg-white px-2 text-sm";

function Projects() {
  const [msg, setMsg] = useState<{ tone: "ok" | "bad"; text: string } | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [adding, setAdding] = useState(false);
  const { data, error, reload } = useData(async () => {
    const sb = supabase();
    const [p, e, h] = await Promise.all([
      sb.from("projects").select("id, name, code, city, status, entity_id, latitude, longitude, project_head_id"),
      sb.from("entities").select("id, code, name").order("code"),
      sb.from("profiles").select("id, full_name").eq("role", "project_head").eq("is_active", true).order("full_name"),
    ]);
    return { projects: must(p) as P[], entities: must(e) as Entity[], heads: must(h) as { id: string; full_name: string }[] };
  }, []);

  const save = async (id: string, patch: Partial<P>) => {
    const { error } = await supabase().from("projects").update(patch).eq("id", id);
    setMsg(error ? { tone: "bad", text: error.message } : { tone: "ok", text: "Saved." });
    reload();
  };

  const add = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const s = (k: string) => String(f.get(k) ?? "").trim() || null;
    const n = (k: string) => { const v = s(k); return v && Number.isFinite(Number(v)) ? Number(v) : null; };
    const { error } = await supabase().from("projects").insert({
      name: s("name"), code: s("code"), city: s("city"), status: s("status") ?? "mobilization", entity_id: s("entity_id"),
      latitude: n("latitude"), longitude: n("longitude"), project_head_id: s("project_head_id"),
    });
    setMsg(error ? { tone: "bad", text: error.message } : { tone: "ok", text: "Project added." });
    if (!error) { setAdding(false); reload(); }
  };

  if (error) return <Notice tone="bad">{error}</Notice>;
  if (!data) return <p className="text-muted">Loading…</p>;
  const ent = new Map(data.entities.map((x) => [x.id, x]));
  const rows = data.projects.filter((p) => showAll || p.status !== "completed")
    .sort((a, b) => (ent.get(a.entity_id ?? "")?.code ?? "~").localeCompare(ent.get(b.entity_id ?? "")?.code ?? "~")
      || (a.city ?? "~").localeCompare(b.city ?? "~") || a.name.localeCompare(b.name));
  const groups = new Map<string, P[]>();
  for (const p of rows) { const k = p.entity_id ?? ""; groups.set(k, [...(groups.get(k) ?? []), p]); }
  const counts = Object.keys(PROJECT_STATUS).map((k) => `${data.projects.filter((p) => p.status === k).length} ${PROJECT_STATUS[k].label.toLowerCase()}`).join(" · ");

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><h1 className="text-2xl font-bold">Projects</h1><p className="text-sm text-muted">{counts}</p></div>
        <div className="flex gap-2">
          <button onClick={() => setShowAll(!showAll)} className="h-10 rounded-lg border border-[#C9CCD1] bg-white px-3 text-sm font-semibold">{showAll ? "Hide completed" : "Show completed"}</button>
          <button onClick={() => setAdding(!adding)} className="h-10 rounded-lg bg-brand px-3 text-sm font-semibold text-white">Add project</button>
        </div>
      </div>
      {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}

      {adding && (
        <form onSubmit={add} className="grid gap-3 rounded-xl border border-line bg-white p-4 sm:grid-cols-2 lg:grid-cols-4">
          <label className="flex flex-col gap-1 text-sm font-semibold">Project name<input name="name" required className={field} /></label>
          <label className="flex flex-col gap-1 text-sm font-semibold">Code<input name="code" className={field} /></label>
          <label className="flex flex-col gap-1 text-sm font-semibold">Entity
            <select name="entity_id" className={field} defaultValue="">{[<option key="" value="">Not set</option>, ...data.entities.map((x) => <option key={x.id} value={x.id}>{x.code}</option>)]}</select>
          </label>
          <label className="flex flex-col gap-1 text-sm font-semibold">City<input name="city" className={field} /></label>
          <label className="flex flex-col gap-1 text-sm font-semibold">Status
            <select name="status" className={field} defaultValue="mobilization">{Object.entries(PROJECT_STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select>
          </label>
          <label className="flex flex-col gap-1 text-sm font-semibold">Project Head
            <select name="project_head_id" className={field} defaultValue="">{[<option key="" value="">Not set</option>, ...data.heads.map((h) => <option key={h.id} value={h.id}>{h.full_name}</option>)]}</select>
          </label>
          <label className="flex flex-col gap-1 text-sm font-semibold">Latitude<input name="latitude" inputMode="decimal" placeholder="12.9010" className={field} /></label>
          <label className="flex flex-col gap-1 text-sm font-semibold">Longitude<input name="longitude" inputMode="decimal" placeholder="80.2279" className={field} /></label>
          <p className="text-xs text-muted sm:col-span-2 lg:col-span-3">Location ranks nearby contractors. In Google Maps, right-click the site and click the numbers to copy them.</p>
          <button className="h-10 rounded-lg bg-brand px-4 font-semibold text-white">Save project</button>
        </form>
      )}

      <section className="overflow-x-auto rounded-xl border border-line bg-white">
        <table className="w-full text-sm">
          <thead className="text-left text-xs text-muted"><tr><th className="px-4 py-2">Project</th><th className="px-4 py-2">Entity</th><th className="px-4 py-2">City</th><th className="px-4 py-2">Status</th><th className="px-4 py-2">Project Head</th><th className="px-4 py-2">Location</th></tr></thead>
          {[...groups].map(([eid, list]) => (
            <tbody key={eid}>
              <tr className="bg-paper"><td colSpan={6} className="px-4 py-2 text-xs font-bold uppercase tracking-wide text-muted">{ent.get(eid)?.code ?? "No entity"}{ent.get(eid)?.name ? ` · ${ent.get(eid)?.name}` : ""} · {list.length}</td></tr>
              {list.map((p) => (
                <tr key={p.id} className="border-t border-[#EFEFEB]">
                  <td className="px-4 py-2"><div className="font-semibold">{p.name}</div><div className="text-xs text-muted">{p.code}</div></td>
                  <td className="px-4 py-2">
                    <select defaultValue={p.entity_id ?? ""} onChange={(e) => save(p.id, { entity_id: e.target.value || null })} className={field} aria-label="Entity">
                      <option value="">Not set</option>{data.entities.map((x) => <option key={x.id} value={x.id}>{x.code}</option>)}
                    </select>
                  </td>
                  <td className="px-4 py-2"><input defaultValue={p.city ?? ""} placeholder="Add city" onBlur={(e) => e.target.value.trim() !== (p.city ?? "") && save(p.id, { city: e.target.value.trim() || null })} className={`${field} w-32`} aria-label="City" /></td>
                  <td className="px-4 py-2">
                    <select defaultValue={p.status} onChange={(e) => save(p.id, { status: e.target.value })} className={field} aria-label="Status">
                      {Object.entries(PROJECT_STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                    </select>
                  </td>
                  <td className="px-4 py-2">
                    <select defaultValue={p.project_head_id ?? ""} onChange={(e) => save(p.id, { project_head_id: e.target.value || null })} className={field} aria-label="Project Head">
                      <option value="">Not set</option>{data.heads.map((h) => <option key={h.id} value={h.id}>{h.full_name}</option>)}
                    </select>
                  </td>
                  <td className="px-4 py-2">{p.latitude != null ? "Set" : <span className="text-warn">Missing</span>}</td>
                </tr>
              ))}
            </tbody>
          ))}
        </table>
      </section>
    </div>
  );
}

export default function Page() {
  return <Shell roles={["admin"]}>{() => <Projects />}</Shell>;
}
