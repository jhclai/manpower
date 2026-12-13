import Link from "next/link";
import { requireProfile } from "@/lib/session";
import { Progress, StatusPill } from "@/components/Progress";
import { STAGE_LABELS } from "@/lib/labels";

type Req = { id: string; required_by: string; priority: number; skilled_count: number; unskilled_count: number; projects: { name: string } | null; trades: { name: string } | null };
type Prog = { requirement_id: string; required: number; committed: number; verified: number; shortfall: number };
type Due = { id: string; requirement_id: string; stage: string; next_action: string | null; next_action_at: string; contractors: { contact_name: string } | null };

export default async function QueuePage() {
  const { supabase } = await requireProfile(["telecaller", "dgm", "project_head", "management", "admin"]);
  const endOfDay = new Date(); endOfDay.setHours(23, 59, 59, 999);
  const [{ data: reqs }, { data: prog }, { data: due }] = await Promise.all([
    supabase.from("requirements").select("id, required_by, priority, skilled_count, unskilled_count, projects(name), trades(name)")
      .in("status", ["approved", "partially_filled"]).order("priority").order("required_by"),
    supabase.from("v_requirement_progress").select("requirement_id, required, committed, verified, shortfall"),
    supabase.from("mobilisations").select("id, requirement_id, stage, next_action, next_action_at, contractors(contact_name)")
      .not("stage", "in", "(verified,dropped)").lte("next_action_at", endOfDay.toISOString()).order("next_action_at").limit(50),
  ]);
  const byId = new Map(((prog ?? []) as Prog[]).map((p) => [p.requirement_id, p]));
  const now = new Date();
  return (
    <div className="grid gap-5 lg:grid-cols-[3fr_2fr]">
      <section className="flex flex-col gap-3">
        <h1 className="text-xl font-bold">Open requirements</h1>
        {((reqs ?? []) as unknown as Req[]).map((r) => {
          const p = byId.get(r.id);
          return (
            <Link key={r.id} href={`/requirements/${r.id}`} className="flex flex-col gap-3 rounded-xl border border-line bg-white p-4 hover:border-brand">
              <div className="flex justify-between gap-2">
                <div>
                  <div className="font-semibold">{r.trades?.name} · {r.skilled_count} skilled + {r.unskilled_count} unskilled</div>
                  <div className="text-xs text-muted">{r.projects?.name} · by {new Date(r.required_by).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</div>
                </div>
                {r.priority === 1 && <StatusPill tone="red">Urgent</StatusPill>}
              </div>
              {p && <Progress required={p.required} committed={p.committed} verified={p.verified} />}
            </Link>
          );
        })}
        {!reqs?.length && <p className="text-muted">No approved requirements open.</p>}
      </section>
      <section className="flex flex-col gap-3">
        <h2 className="text-xl font-bold">Follow-ups due today</h2>
        {((due ?? []) as unknown as Due[]).map((m) => (
          <Link key={m.id} href={`/requirements/${m.requirement_id}?m=${m.id}`} className="flex items-center justify-between gap-2 rounded-xl border border-line bg-white p-3 hover:border-brand">
            <div>
              <div className="font-semibold">{m.contractors?.contact_name}</div>
              <div className="text-xs text-muted">{m.next_action} · {STAGE_LABELS[m.stage]}</div>
            </div>
            <StatusPill tone={new Date(m.next_action_at) < now ? "red" : "amber"}>
              {new Date(m.next_action_at).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}
            </StatusPill>
          </Link>
        ))}
        {!due?.length && <p className="text-muted">Nothing due.</p>}
      </section>
    </div>
  );
}
