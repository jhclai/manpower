"use client";

import { useState } from "react";
import { Shell, Notice } from "@/components/Shell";
import { StatusPill } from "@/components/Progress";
import { STAGE_LABELS } from "@/lib/labels";
import { supabase } from "@/lib/supabase/client";
import { useData, must } from "@/lib/useData";
import { myProjectIds, fmtDate } from "@/lib/projects";
import type { Profile } from "@/components/Auth";

type Mob = { id: string; stage: string; committed_skilled: number; committed_unskilled: number; expected_reporting_date: string | null;
  contractors: { contact_name: string; firm_name: string | null } | null;
  requirements: { project_id: string; trades: { name: string } | null; projects: { name: string } | null } | null };

function Verify({ profile }: { profile: Profile }) {
  const [msg, setMsg] = useState<{ tone: "ok" | "bad"; text: string } | null>(null);
  const { data, reload } = useData(async () => {
    const ids = new Set(await myProjectIds(profile.id));
    const res = await supabase().from("mobilisations")
      .select("id, stage, committed_skilled, committed_unskilled, expected_reporting_date, contractors(contact_name, firm_name), requirements(project_id, trades(name), projects(name))")
      .in("stage", ["travel_confirmed", "mobilised", "reported", "verified"]).order("expected_reporting_date", { ascending: true, nullsFirst: false });
    return (must(res) as unknown as Mob[]).filter((x) => x.requirements && (profile.role === "admin" || ids.has(x.requirements.project_id)));
  }, [profile.id]);

  const submit = async (e: React.FormEvent<HTMLFormElement>, id: string) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const sk = Number(f.get("sk")), un = Number(f.get("un"));
    if (![sk, un].every((n) => Number.isInteger(n) && n >= 0)) return setMsg({ tone: "bad", text: "Counts must be whole numbers." });
    const { error } = await supabase().from("site_verifications").insert({
      mobilisation_id: id, reported_skilled: sk, reported_unskilled: un, verified_by: profile.id, remarks: String(f.get("remarks") ?? "").slice(0, 500) || null,
    });
    setMsg(error ? { tone: "bad", text: "Could not save: " + error.message } : { tone: "ok", text: "Headcount saved." });
    reload();
  };

  return (
    <div className="mx-auto flex max-w-xl flex-col gap-4">
      <h1 className="text-2xl font-bold">Verify arrival</h1>
      <p className="text-sm text-muted">Count the workers physically present today. Only this count is treated as mobilised.</p>
      {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
      {data && data.length === 0 && <p className="text-muted">No gangs due at your projects.</p>}
      {data?.map((m) => (
        <form key={m.id} onSubmit={(e) => submit(e, m.id)} className="flex flex-col gap-3 rounded-xl border border-line bg-white p-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="font-semibold">{m.contractors?.firm_name ?? m.contractors?.contact_name}</div>
              <div className="text-xs text-muted">{m.requirements?.trades?.name} · {m.requirements?.projects?.name}{m.expected_reporting_date ? ` · due ${fmtDate(m.expected_reporting_date)}` : ""}</div>
            </div>
            <StatusPill tone={m.stage === "verified" ? "green" : "amber"}>{STAGE_LABELS[m.stage]}</StatusPill>
          </div>
          <div className="text-sm">Committed: <b>{m.committed_skilled}</b> skilled, <b>{m.committed_unskilled}</b> unskilled</div>
          <div className="grid grid-cols-2 gap-2">
            <label className="flex flex-col gap-1 text-sm font-semibold">Skilled present<input name="sk" inputMode="numeric" required pattern="[0-9]*" defaultValue={0} className="h-12 rounded-lg border border-[#C9CCD1] px-3 text-xl font-bold" /></label>
            <label className="flex flex-col gap-1 text-sm font-semibold">Unskilled present<input name="un" inputMode="numeric" required pattern="[0-9]*" defaultValue={0} className="h-12 rounded-lg border border-[#C9CCD1] px-3 text-xl font-bold" /></label>
          </div>
          <input name="remarks" placeholder="Remarks (optional)" className="h-11 rounded-lg border border-[#C9CCD1] px-3" />
          <button className="h-12 rounded-xl bg-ok font-semibold text-white">Confirm verified headcount</button>
        </form>
      ))}
    </div>
  );
}

export default function Page() {
  return <Shell roles={["site_engineer", "dgm", "project_head", "admin"]}>{(p) => <Verify profile={p} />}</Shell>;
}
