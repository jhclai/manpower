"use client";

import { useState } from "react";
import { Shell, Notice } from "@/components/Shell";
import { supabase } from "@/lib/supabase/client";
import { useData, must } from "@/lib/useData";
import { myProjectIds, NO_ID, fmtDate } from "@/lib/projects";
import type { Profile } from "@/components/Auth";

type Req = {
  id: string; skilled_count: number; unskilled_count: number; required_by: string; priority: number; scope_note: string | null;
  projects: { name: string } | null; trades: { name: string } | null; profiles: { full_name: string } | null;
};

function Approvals({ profile }: { profile: Profile }) {
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<{ tone: "ok" | "bad"; text: string } | null>(null);
  const { data, error, reload } = useData(async () => {
    let q = supabase().from("requirements")
      .select("id, skilled_count, unskilled_count, required_by, priority, scope_note, projects(name), trades(name), profiles!requirements_raised_by_fkey(full_name)")
      .eq("status", "pending_approval").order("priority").order("required_by");
    if (profile.role !== "admin") { const ids = await myProjectIds(profile.id); q = q.in("project_id", ids.length ? ids : [NO_ID]); }
    return must(await q) as unknown as Req[];
  }, [profile.id]);

  const decide = async (id: string, approve: boolean) => {
    const reason = (reasons[id] ?? "").trim();
    if (!approve && !reason) return setMsg({ tone: "bad", text: "Type a reason before rejecting." });
    const { error } = await supabase().from("requirements")
      .update(approve ? { status: "approved" } : { status: "rejected", rejection_reason: reason })
      .eq("id", id).eq("status", "pending_approval");
    setMsg(error ? { tone: "bad", text: error.message } : { tone: "ok", text: approve ? "Approved. The call team can start." : "Rejected." });
    reload();
  };

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4">
      <h1 className="text-xl font-bold">Waiting for your approval ({data?.length ?? "…"})</h1>
      {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
      {error && <Notice tone="bad">{error}</Notice>}
      {data?.length === 0 && <p className="text-muted">Nothing waiting.</p>}
      {data?.map((r) => (
        <article key={r.id} className="flex flex-col gap-3 rounded-xl border border-line bg-white p-4">
          <div>
            <div className="font-semibold">{r.trades?.name} · {r.skilled_count} skilled + {r.unskilled_count} unskilled{r.priority === 1 ? " · Urgent" : ""}</div>
            <div className="text-sm text-muted">{r.projects?.name} · needed by {fmtDate(r.required_by)} · raised by {r.profiles?.full_name}</div>
            {r.scope_note && <p className="mt-1 text-sm">{r.scope_note}</p>}
          </div>
          <div className="flex flex-wrap gap-2">
            <button onClick={() => decide(r.id, true)} className="min-h-11 flex-1 rounded-lg bg-ok px-4 font-semibold text-white">Approve</button>
            <input value={reasons[r.id] ?? ""} onChange={(e) => setReasons({ ...reasons, [r.id]: e.target.value })} placeholder="Reason, if rejecting" className="min-h-11 flex-[2] rounded-lg border border-[#C9CCD1] px-3" aria-label="Rejection reason" />
            <button onClick={() => decide(r.id, false)} className="min-h-11 rounded-lg border border-bad px-4 font-semibold text-bad">Reject</button>
          </div>
        </article>
      ))}
    </div>
  );
}

export default function Page() {
  return <Shell roles={["project_head", "admin"]}>{(p) => <Approvals profile={p} />}</Shell>;
}
