import Link from "next/link";
import { requireProfile } from "@/lib/session";
import { Progress, StatusPill } from "@/components/Progress";
import { STATUS_LABELS } from "@/lib/labels";

type Req = {
  id: string; skilled_count: number; unskilled_count: number; required_by: string; status: string; priority: number;
  rejection_reason: string | null; projects: { name: string } | null; trades: { name: string } | null;
};
type Prog = { requirement_id: string; required: number; committed: number; verified: number; shortfall: number };

const TONE: Record<string, "grey" | "amber" | "green" | "red" | "blue"> = {
  pending_approval: "amber", approved: "blue", rejected: "red", partially_filled: "amber", filled: "green",
};

export default async function SitePage({ searchParams }: PageProps<"/site">) {
  const { supabase, profile } = await requireProfile(["site_engineer", "dgm", "project_head", "management", "admin"]);
  const { sent } = await searchParams;
  const { data: mine } = await supabase.from("project_members").select("project_id").eq("user_id", profile.id);
  const ids = (mine ?? []).map((m) => m.project_id);
  const [{ data: reqs }, { data: prog }] = await Promise.all([
    supabase.from("requirements")
      .select("id, skilled_count, unskilled_count, required_by, status, priority, rejection_reason, projects(name), trades(name)")
      .in("project_id", ids.length ? ids : ["00000000-0000-0000-0000-000000000000"])
      .not("status", "in", "(closed,cancelled)")
      .order("required_by"),
    supabase.from("v_requirement_progress").select("requirement_id, required, committed, verified, shortfall")
      .in("project_id", ids.length ? ids : ["00000000-0000-0000-0000-000000000000"]),
  ]);
  const byId = new Map(((prog ?? []) as Prog[]).map((p) => [p.requirement_id, p]));

  return (
    <div className="mx-auto flex max-w-xl flex-col gap-4">
      {sent && <p role="status" className="rounded-xl bg-[#E3F4E8] p-3 text-sm font-semibold text-[#14632F]">Sent to your Project Head for approval.</p>}
      <div className="grid grid-cols-2 gap-2">
        <Link href="/site/new" className="flex min-h-14 items-center justify-center rounded-xl bg-brand font-semibold text-white">Raise requirement</Link>
        <Link href="/site/verify" className="flex min-h-14 items-center justify-center rounded-xl bg-ok font-semibold text-white">Verify arrivals</Link>
      </div>
      <h1 className="text-xl font-bold">Open requirements</h1>
      {(reqs as unknown as Req[] | null)?.length ? null : <p className="text-muted">None open.</p>}
      {((reqs ?? []) as unknown as Req[]).map((r) => {
        const p = byId.get(r.id);
        return (
          <article key={r.id} className="flex flex-col gap-3 rounded-xl border border-line bg-white p-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="font-semibold">{r.trades?.name} · {r.skilled_count} skilled + {r.unskilled_count} unskilled</div>
                <div className="text-xs text-muted">{r.projects?.name} · by {new Date(r.required_by).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}{r.priority === 1 ? " · Urgent" : ""}</div>
              </div>
              <StatusPill tone={TONE[r.status] ?? "grey"}>{STATUS_LABELS[r.status]}</StatusPill>
            </div>
            {r.status === "rejected" && r.rejection_reason && <p className="text-sm text-bad">Reason: {r.rejection_reason}</p>}
            {p && r.status !== "pending_approval" && r.status !== "rejected" && <Progress required={p.required} committed={p.committed} verified={p.verified} />}
          </article>
        );
      })}
    </div>
  );
}
