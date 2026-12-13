"use client";

import Link from "next/link";
import { Shell, Notice } from "@/components/Shell";
import { Progress, StatusPill } from "@/components/Progress";
import { STAGE_LABELS } from "@/lib/labels";
import { supabase } from "@/lib/supabase/client";
import { useData, must } from "@/lib/useData";
import { fmtDate } from "@/lib/projects";

type Req = { id: string; required_by: string; priority: number; skilled_count: number; unskilled_count: number; projects: { name: string } | null; trades: { name: string } | null };
type Prog = { requirement_id: string; required: number; committed: number; verified: number };
type Due = { id: string; requirement_id: string; stage: string; next_action: string | null; next_action_at: string; contractors: { contact_name: string } | null };

function Queue() {
  const { data, error } = useData(async () => {
    const sb = supabase();
    const endOfDay = new Date(); endOfDay.setHours(23, 59, 59, 999);
    const [reqs, prog, due] = await Promise.all([
      sb.from("requirements").select("id, required_by, priority, skilled_count, unskilled_count, projects(name), trades(name)")
        .in("status", ["approved", "partially_filled"]).order("priority").order("required_by"),
      sb.from("v_requirement_progress").select("requirement_id, required, committed, verified"),
      sb.from("mobilisations").select("id, requirement_id, stage, next_action, next_action_at, contractors(contact_name)")
        .not("stage", "in", "(verified,dropped)").lte("next_action_at", endOfDay.toISOString()).order("next_action_at").limit(50),
    ]);
    return {
      reqs: must(reqs) as unknown as Req[], due: must(due) as unknown as Due[],
      prog: new Map((must(prog) as Prog[]).map((p) => [p.requirement_id, p])), now: new Date(),
    };
  }, []);

  return (
    <div className="grid gap-5 lg:grid-cols-[3fr_2fr]">
      {error && <Notice tone="bad">{error}</Notice>}
      <section className="flex flex-col gap-3">
        <h1 className="text-xl font-bold">Open requirements</h1>
        {data?.reqs.map((r) => {
          const p = data.prog.get(r.id);
          return (
            <Link key={r.id} href={`/requirement/?id=${r.id}`} className="flex flex-col gap-3 rounded-xl border border-line bg-white p-4 hover:border-brand">
              <div className="flex justify-between gap-2">
                <div>
                  <div className="font-semibold">{r.trades?.name} · {r.skilled_count} skilled + {r.unskilled_count} unskilled</div>
                  <div className="text-xs text-muted">{r.projects?.name} · by {fmtDate(r.required_by)}</div>
                </div>
                {r.priority === 1 && <StatusPill tone="red">Urgent</StatusPill>}
              </div>
              {p && <Progress required={p.required} committed={p.committed} verified={p.verified} />}
            </Link>
          );
        })}
        {data?.reqs.length === 0 && <p className="text-muted">No approved requirements open.</p>}
      </section>
      <section className="flex flex-col gap-3">
        <h2 className="text-xl font-bold">Follow-ups due today</h2>
        {data?.due.map((m) => (
          <Link key={m.id} href={`/requirement/?id=${m.requirement_id}&m=${m.id}`} className="flex items-center justify-between gap-2 rounded-xl border border-line bg-white p-3 hover:border-brand">
            <div>
              <div className="font-semibold">{m.contractors?.contact_name}</div>
              <div className="text-xs text-muted">{m.next_action} · {STAGE_LABELS[m.stage]}</div>
            </div>
            <StatusPill tone={new Date(m.next_action_at) < data.now ? "red" : "amber"}>
              {new Date(m.next_action_at).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}
            </StatusPill>
          </Link>
        ))}
        {data?.due.length === 0 && <p className="text-muted">Nothing due.</p>}
      </section>
    </div>
  );
}

export default function Page() {
  return <Shell roles={["telecaller", "dgm", "project_head", "admin"]}>{() => <Queue />}</Shell>;
}
