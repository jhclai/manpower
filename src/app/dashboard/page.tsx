"use client";

import { Shell, Notice } from "@/components/Shell";
import { Progress, StatusPill } from "@/components/Progress";
import { STAGE_LABELS } from "@/lib/labels";
import { supabase } from "@/lib/supabase/client";
import { useData, must } from "@/lib/useData";
import { PROJECT_STATUS, fmtDate } from "@/lib/projects";

type Proj = { project_id: string; name: string; city: string | null; status: string; entity: string | null;
  open_requirements: number; required: number; committed: number; verified: number; shortfall: number };
type Overdue = { id: string; stage: string; next_action: string | null; next_action_at: string; contractors: { contact_name: string } | null; profiles: { full_name: string } | null };

const byEntityCity = (a: Proj, b: Proj) =>
  (a.entity ?? "~").localeCompare(b.entity ?? "~") || (a.city ?? "~").localeCompare(b.city ?? "~") || a.name.localeCompare(b.name);

function Dashboard() {
  const { data, error } = useData(async () => {
    const sb = supabase();
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const [projects, overdue, ver] = await Promise.all([
      sb.from("v_project_shortfall").select("*").neq("status", "completed"),
      sb.from("mobilisations").select("id, stage, next_action, next_action_at, contractors(contact_name), profiles!mobilisations_owner_id_fkey(full_name)")
        .not("stage", "in", "(verified,dropped)").lt("next_action_at", now.toISOString()).order("next_action_at").limit(20),
      sb.from("site_verifications").select("mobilisation_id, reported_skilled, reported_unskilled, verified_on, created_at")
        .gte("verified_on", monthStart.toISOString().slice(0, 10)).order("created_at"),
    ]);
    const latest = new Map<string, number>();
    for (const v of must(ver) as { mobilisation_id: string; reported_skilled: number; reported_unskilled: number }[])
      latest.set(v.mobilisation_id, v.reported_skilled + v.reported_unskilled);
    return { p: (must(projects) as Proj[]).sort(byEntityCity), od: must(overdue) as unknown as Overdue[],
      verifiedThisMonth: [...latest.values()].reduce((a, b) => a + b, 0) };
  }, []);

  if (error) return <Notice tone="bad">{error}</Notice>;
  if (!data) return <p className="text-muted">Loading…</p>;
  const { p, od } = data;
  const sum = (k: "shortfall" | "committed" | "verified") => p.reduce((a, x) => a + Number(x[k] ?? 0), 0);
  const tiles = [
    { label: "Verified workers this month", value: data.verifiedThisMonth, tone: "text-ok" },
    { label: "Open shortfall", value: sum("shortfall"), tone: "text-bad" },
    { label: "Committed, not yet verified", value: Math.max(0, sum("committed") - sum("verified")), tone: "text-warn" },
    { label: "Overdue next actions", value: od.length, tone: "text-bad" },
  ];
  const groups = new Map<string, Proj[]>();
  for (const x of p) { const k = x.entity ?? "No entity"; groups.set(k, [...(groups.get(k) ?? []), x]); }

  return (
    <div className="flex flex-col gap-5">
      <h1 className="text-2xl font-bold">{sum("shortfall")} workers short across {p.filter((x) => x.shortfall > 0).length} projects</h1>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {tiles.map((t) => (
          <div key={t.label} className="rounded-xl border border-line bg-white p-4">
            <div className="text-xs text-muted">{t.label}</div>
            <div className={`mt-1 text-3xl font-bold ${t.tone}`}>{t.value}</div>
          </div>
        ))}
      </div>
      <section className="overflow-x-auto rounded-xl border border-line bg-white">
        <h2 className="border-b border-line px-4 py-3 font-semibold">Shortfall by project <span className="text-sm font-normal text-muted">(by entity, then city; completed projects hidden)</span></h2>
        <table className="w-full text-sm">
          <thead className="text-left text-xs text-muted"><tr><th className="px-4 py-2">Project</th><th className="px-4 py-2">City</th><th className="px-4 py-2">Status</th><th className="px-4 py-2">Open</th><th className="px-4 py-2 text-right">Short</th><th className="w-1/3 px-4 py-2">Progress</th></tr></thead>
          {[...groups].map(([entity, rows]) => (
            <tbody key={entity}>
              <tr className="bg-paper"><td colSpan={6} className="px-4 py-2 text-xs font-bold uppercase tracking-wide text-muted">{entity} · {rows.length}</td></tr>
              {rows.map((x) => (
                <tr key={x.project_id} className="border-t border-[#EFEFEB]">
                  <td className="px-4 py-3 font-semibold">{x.name}</td>
                  <td className="px-4 py-3">{x.city ?? <span className="text-muted">Not set</span>}</td>
                  <td className="px-4 py-3"><StatusPill tone={PROJECT_STATUS[x.status]?.tone ?? "grey"}>{PROJECT_STATUS[x.status]?.label ?? x.status}</StatusPill></td>
                  <td className="px-4 py-3">{x.open_requirements}</td>
                  <td className={`px-4 py-3 text-right font-bold ${x.shortfall > 0 ? "text-bad" : "text-muted"}`}>{x.shortfall}</td>
                  <td className="px-4 py-3">{Number(x.required) > 0 ? <Progress required={Number(x.required)} committed={Number(x.committed)} verified={Number(x.verified)} /> : <span className="text-xs text-muted">No open requirement</span>}</td>
                </tr>
              ))}
            </tbody>
          ))}
        </table>
      </section>
      <section className="overflow-x-auto rounded-xl border border-line bg-white">
        <h2 className="border-b border-line px-4 py-3 font-semibold">Overdue next actions</h2>
        {od.length === 0 ? <p className="px-4 py-3 text-muted">None overdue.</p> : (
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-muted"><tr><th className="px-4 py-2">Due</th><th className="px-4 py-2">Contractor</th><th className="px-4 py-2">Stage</th><th className="px-4 py-2">Next action</th><th className="px-4 py-2">Owner</th></tr></thead>
            <tbody>
              {od.map((m) => (
                <tr key={m.id} className="border-t border-[#EFEFEB]">
                  <td className="px-4 py-3 font-semibold text-bad">{fmtDate(m.next_action_at)}</td>
                  <td className="px-4 py-3">{m.contractors?.contact_name}</td>
                  <td className="px-4 py-3">{STAGE_LABELS[m.stage]}</td>
                  <td className="px-4 py-3">{m.next_action}</td>
                  <td className="px-4 py-3">{m.profiles?.full_name ?? "Unassigned"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}

export default function Page() {
  return <Shell roles={["management", "project_head", "admin", "dgm"]}>{() => <Dashboard />}</Shell>;
}
