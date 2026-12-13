"use client";

import Link from "next/link";
import { Shell, Notice } from "@/components/Shell";
import { Progress, StatusPill } from "@/components/Progress";
import { STATUS_LABELS } from "@/lib/labels";
import { supabase } from "@/lib/supabase/client";
import { useData, must, useQueryParam } from "@/lib/useData";
import { myProjectIds, NO_ID, fmtDate } from "@/lib/projects";
import type { Profile } from "@/components/Auth";

type Req = { id: string; skilled_count: number; unskilled_count: number; required_by: string; status: string; priority: number;
  rejection_reason: string | null; projects: { name: string } | null; trades: { name: string } | null };
type Prog = { requirement_id: string; required: number; committed: number; verified: number };
const TONE: Record<string, "grey" | "amber" | "green" | "red" | "blue"> = { pending_approval: "amber", approved: "blue", rejected: "red", partially_filled: "amber", filled: "green" };

function SiteHome({ profile }: { profile: Profile }) {
  const sent = useQueryParam("sent") != null;
  const { data, error } = useData(async () => {
    const sb = supabase();
    const ids = await myProjectIds(profile.id);
    const list = ids.length ? ids : [NO_ID];
    const [reqs, prog] = await Promise.all([
      sb.from("requirements").select("id, skilled_count, unskilled_count, required_by, status, priority, rejection_reason, projects(name), trades(name)")
        .in("project_id", list).not("status", "in", "(closed,cancelled)").order("required_by"),
      sb.from("v_requirement_progress").select("requirement_id, required, committed, verified").in("project_id", list),
    ]);
    return { reqs: must(reqs) as unknown as Req[], prog: new Map((must(prog) as Prog[]).map((p) => [p.requirement_id, p])) };
  }, [profile.id]);

  return (
    <div className="mx-auto flex max-w-xl flex-col gap-4">
      {sent && <Notice tone="ok">Sent to your Project Head for approval.</Notice>}
      <div className="grid grid-cols-2 gap-2">
        <Link href="/site/new/" className="flex min-h-14 items-center justify-center rounded-xl bg-brand font-semibold text-white">Raise requirement</Link>
        <Link href="/site/verify/" className="flex min-h-14 items-center justify-center rounded-xl bg-ok font-semibold text-white">Verify arrivals</Link>
      </div>
      <h1 className="text-xl font-bold">Open requirements</h1>
      {error && <Notice tone="bad">{error}</Notice>}
      {data && data.reqs.length === 0 && <p className="text-muted">None open.</p>}
      {data?.reqs.map((r) => {
        const p = data.prog.get(r.id);
        return (
          <article key={r.id} className="flex flex-col gap-3 rounded-xl border border-line bg-white p-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="font-semibold">{r.trades?.name} · {r.skilled_count} skilled + {r.unskilled_count} unskilled</div>
                <div className="text-xs text-muted">{r.projects?.name} · by {fmtDate(r.required_by)}{r.priority === 1 ? " · Urgent" : ""}</div>
              </div>
              <StatusPill tone={TONE[r.status] ?? "grey"}>{STATUS_LABELS[r.status]}</StatusPill>
            </div>
            {r.status === "rejected" && r.rejection_reason && <p className="text-sm text-bad">Reason: {r.rejection_reason}</p>}
            {p && !["pending_approval", "rejected"].includes(r.status) && <Progress required={p.required} committed={p.committed} verified={p.verified} />}
          </article>
        );
      })}
    </div>
  );
}

export default function Page() {
  return <Shell roles={["site_engineer", "dgm", "project_head", "admin"]}>{(p) => <SiteHome profile={p} />}</Shell>;
}
