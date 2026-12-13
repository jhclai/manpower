import { requireProfile } from "@/lib/session";
import { Progress } from "@/components/Progress";
import { STAGE_LABELS } from "@/lib/labels";

type Proj = { project_id: string; name: string; open_requirements: number; required: number; committed: number; verified: number; shortfall: number };
type Overdue = { id: string; stage: string; next_action: string | null; next_action_at: string; contractors: { contact_name: string } | null; profiles: { full_name: string } | null };

export default async function DashboardPage() {
  const { supabase } = await requireProfile(["management", "project_head", "admin", "dgm"]);
  const monthStart = new Date(); monthStart.setDate(1);
  const [{ data: projects }, { data: overdue }, { data: verifiedRows }] = await Promise.all([
    supabase.from("v_project_shortfall").select("*").order("shortfall", { ascending: false }),
    supabase.from("mobilisations")
      .select("id, stage, next_action, next_action_at, contractors(contact_name), profiles!mobilisations_owner_id_fkey(full_name)")
      .not("stage", "in", "(verified,dropped)").lt("next_action_at", new Date().toISOString())
      .order("next_action_at").limit(20),
    supabase.from("site_verifications").select("mobilisation_id, reported_skilled, reported_unskilled, verified_on")
      .gte("verified_on", monthStart.toISOString().slice(0, 10)),
  ]);
  const p = (projects ?? []) as Proj[];
  const sum = (k: keyof Proj) => p.reduce((a, x) => a + Number(x[k] ?? 0), 0);
  // Latest verification per mobilisation this month (headcount is cumulative, latest wins).
  const latest = new Map<string, number>();
  for (const v of verifiedRows ?? []) latest.set(v.mobilisation_id, v.reported_skilled + v.reported_unskilled);
  const verifiedThisMonth = [...latest.values()].reduce((a, b) => a + b, 0);
  const od = (overdue ?? []) as unknown as Overdue[];

  const tiles = [
    { label: "Verified workers this month", value: verifiedThisMonth, tone: "text-ok" },
    { label: "Open shortfall", value: sum("shortfall"), tone: "text-bad" },
    { label: "Committed, not yet verified", value: Math.max(0, sum("committed") - sum("verified")), tone: "text-warn" },
    { label: "Overdue next actions", value: od.length, tone: "text-bad" },
  ];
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
        <h2 className="border-b border-line px-4 py-3 font-semibold">Shortfall by project</h2>
        <table className="w-full text-sm">
          <thead className="text-left text-xs text-muted"><tr><th className="px-4 py-2">Project</th><th className="px-4 py-2">Open</th><th className="px-4 py-2 text-right">Short</th><th className="w-2/5 px-4 py-2">Progress</th></tr></thead>
          <tbody>
            {p.map((x) => (
              <tr key={x.project_id} className="border-t border-[#EFEFEB]">
                <td className="px-4 py-3 font-semibold">{x.name}</td>
                <td className="px-4 py-3">{x.open_requirements}</td>
                <td className="px-4 py-3 text-right font-bold text-bad">{x.shortfall}</td>
                <td className="px-4 py-3"><Progress required={Number(x.required)} committed={Number(x.committed)} verified={Number(x.verified)} /></td>
              </tr>
            ))}
          </tbody>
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
                  <td className="px-4 py-3 font-semibold text-bad">{new Date(m.next_action_at).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</td>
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
