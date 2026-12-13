"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Shell, Notice } from "@/components/Shell";
import { supabase } from "@/lib/supabase/client";
import { useData, must } from "@/lib/useData";
import { myProjectIds, NO_ID } from "@/lib/projects";
import type { Profile } from "@/components/Auth";

type Option = { id: string | number; name: string };
const addDays = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };

function Stepper({ label, hint, value, onChange }: { label: string; hint: string; value: number; onChange: (n: number) => void }) {
  const set = (n: number) => onChange(Math.max(0, Math.min(500, n)));
  return (
    <div className="flex items-center justify-between rounded-xl border border-line bg-white px-4 py-3">
      <div><div className="font-semibold">{label}</div><div className="text-xs text-muted">{hint}</div></div>
      <div className="flex items-center gap-2">
        <button type="button" aria-label={`Fewer ${label}`} onClick={() => set(value - 1)} className="h-11 w-11 rounded-lg border border-[#C9CCD1] bg-white text-2xl">−</button>
        <input inputMode="numeric" value={value} onChange={(e) => set(Number(e.target.value.replace(/\D/g, "")) || 0)} className="h-11 w-14 text-center text-xl font-bold" aria-label={label} />
        <button type="button" aria-label={`More ${label}`} onClick={() => set(value + 1)} className="h-11 w-11 rounded-lg bg-brand text-2xl text-white">+</button>
      </div>
    </div>
  );
}

function RequirementForm({ profile }: { profile: Profile }) {
  const router = useRouter();
  const { data } = useData(async () => {
    const sb = supabase();
    let pq = sb.from("projects").select("id, name").eq("is_active", true).neq("status", "completed").order("name");
    if (profile.role !== "admin") { const ids = await myProjectIds(profile.id); pq = pq.in("id", ids.length ? ids : [NO_ID]); }
    const [p, t] = await Promise.all([pq, sb.from("trades").select("id, name").is("parent_id", null).order("sort_order")]);
    return { projects: must(p) as Option[], trades: must(t) as Option[] };
  }, [profile.id]);
  const quick = [{ label: "In 3 days", value: addDays(3) }, { label: "In 7 days", value: addDays(7) }];
  const [project, setProject] = useState("");
  const [trade, setTrade] = useState<string | number>("");
  const [skilled, setSkilled] = useState(0);
  const [unskilled, setUnskilled] = useState(0);
  const [date, setDate] = useState(quick[1].value);
  const [urgent, setUrgent] = useState(false);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const tile = (on: boolean) => `min-h-12 rounded-lg border px-2 text-sm font-semibold ${on ? "border-brand bg-brand text-white" : "border-[#C9CCD1] bg-white"}`;

  if (!data) return <p className="text-muted">Loading…</p>;
  if (data.projects.length === 0) return <p className="rounded-xl bg-white p-4">You are not on any active project yet. Ask the admin to add you to your site.</p>;
  const projectId = project || String(data.projects[0].id);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!trade) return setError("Choose a trade.");
    if (skilled + unskilled === 0) return setError("Add at least one worker.");
    setBusy(true); setError(null);
    const { error } = await supabase().from("requirements").insert({
      project_id: projectId, trade_id: trade, skilled_count: skilled, unskilled_count: unskilled,
      required_by: date, priority: urgent ? 1 : 2, scope_note: note.slice(0, 500) || null, status: "pending_approval",
    });
    setBusy(false);
    if (error) setError("Could not save: " + error.message); else router.push("/site/?sent=1");
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-5 pb-28">
      {data.projects.length > 1 && (
        <label className="flex flex-col gap-2 text-sm font-semibold text-[#4A4F57]">Project
          <select value={projectId} onChange={(e) => setProject(e.target.value)} className="h-12 rounded-lg border border-[#C9CCD1] bg-white px-3 text-base">
            {data.projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </label>
      )}
      <fieldset>
        <legend className="mb-2 text-sm font-semibold text-[#4A4F57]">1. Trade</legend>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {data.trades.map((t) => <button type="button" key={t.id} onClick={() => setTrade(t.id)} aria-pressed={trade === t.id} className={tile(trade === t.id)}>{t.name}</button>)}
        </div>
      </fieldset>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-semibold text-[#4A4F57]">2. Workers needed</legend>
        <Stepper label="Skilled" hint="Mason, fitter, carpenter" value={skilled} onChange={setSkilled} />
        <Stepper label="Unskilled" hint="Helpers" value={unskilled} onChange={setUnskilled} />
      </fieldset>
      <fieldset>
        <legend className="mb-2 text-sm font-semibold text-[#4A4F57]">3. Needed at site by</legend>
        <div className="grid grid-cols-3 gap-2">
          {quick.map((q) => <button type="button" key={q.label} onClick={() => setDate(q.value)} className={tile(date === q.value)}>{q.label}</button>)}
          <input type="date" value={date} min={addDays(0)} onChange={(e) => setDate(e.target.value)} className="min-h-12 rounded-lg border border-[#C9CCD1] bg-white px-2 text-sm" aria-label="Pick date" />
        </div>
      </fieldset>
      <label className="flex items-center gap-3 text-sm font-semibold"><input type="checkbox" checked={urgent} onChange={(e) => setUrgent(e.target.checked)} className="h-5 w-5" /> Urgent</label>
      <label className="flex flex-col gap-2 text-sm font-semibold text-[#4A4F57]">4. Note (optional)
        <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} placeholder="e.g. 4th floor slab, aluminium formwork" className="h-12 rounded-lg border border-[#C9CCD1] bg-white px-3 text-base font-normal" />
      </label>
      <div className="fixed inset-x-0 bottom-0 border-t border-line bg-white p-4">
        <div className="mx-auto flex max-w-xl flex-col gap-2">
          {error && <Notice tone="bad">{error}</Notice>}
          <button disabled={busy} className="rounded-xl bg-brand py-3 text-base font-semibold text-white disabled:opacity-60">{busy ? "Sending…" : "Send for Project Head approval"}</button>
        </div>
      </div>
    </form>
  );
}

export default function Page() {
  return (
    <Shell roles={["site_engineer", "dgm", "project_head", "admin"]}>
      {(p) => <div className="mx-auto max-w-xl"><h1 className="mb-4 text-2xl font-bold">Raise requirement</h1><RequirementForm profile={p} /></div>}
    </Shell>
  );
}
