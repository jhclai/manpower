import { revalidatePath } from "next/cache";
import { requireProfile, myProjectIds, NO_ID } from "@/lib/session";

const APPROVERS = ["project_head", "admin"] as const;

async function decide(formData: FormData) {
  "use server";
  const { supabase } = await requireProfile([...APPROVERS]);
  const id = String(formData.get("id"));
  const decision = String(formData.get("decision"));
  const reason = String(formData.get("reason") ?? "").trim();
  if (decision === "reject" && !reason) return; // the database also refuses a rejection without a reason
  await supabase.from("requirements")
    .update(decision === "approve" ? { status: "approved" } : { status: "rejected", rejection_reason: reason })
    .eq("id", id).eq("status", "pending_approval");
  revalidatePath("/approvals");
}

type Req = {
  id: string; skilled_count: number; unskilled_count: number; required_by: string; priority: number; scope_note: string | null;
  created_at: string; projects: { name: string } | null; trades: { name: string } | null; profiles: { full_name: string } | null;
};

export default async function ApprovalsPage() {
  const { supabase, profile } = await requireProfile([...APPROVERS]);
  const ids = profile.role === "admin" ? null : await myProjectIds(supabase, profile.id);
  let q = supabase.from("requirements")
    .select("id, skilled_count, unskilled_count, required_by, priority, scope_note, created_at, projects(name), trades(name), profiles!requirements_raised_by_fkey(full_name)")
    .eq("status", "pending_approval").order("priority").order("required_by");
  if (ids) q = q.in("project_id", ids.length ? ids : [NO_ID]);
  const { data } = await q;
  const reqs = (data ?? []) as unknown as Req[];
  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4">
      <h1 className="text-xl font-bold">Waiting for your approval ({reqs.length})</h1>
      {reqs.length === 0 && <p className="text-muted">Nothing waiting.</p>}
      {reqs.map((r) => (
        <article key={r.id} className="flex flex-col gap-3 rounded-xl border border-line bg-white p-4">
          <div>
            <div className="font-semibold">{r.trades?.name} · {r.skilled_count} skilled + {r.unskilled_count} unskilled{r.priority === 1 ? " · Urgent" : ""}</div>
            <div className="text-sm text-muted">{r.projects?.name} · needed by {new Date(r.required_by).toLocaleDateString("en-IN", { day: "numeric", month: "short" })} · raised by {r.profiles?.full_name}</div>
            {r.scope_note && <p className="mt-1 text-sm">{r.scope_note}</p>}
          </div>
          <form action={decide} className="flex flex-wrap gap-2">
            <input type="hidden" name="id" value={r.id} />
            <button name="decision" value="approve" className="min-h-11 flex-1 rounded-lg bg-ok px-4 font-semibold text-white">Approve</button>
            <input name="reason" placeholder="Reason, if rejecting" className="min-h-11 flex-[2] rounded-lg border border-[#C9CCD1] px-3" aria-label="Rejection reason" />
            <button name="decision" value="reject" className="min-h-11 rounded-lg border border-bad px-4 font-semibold text-bad">Reject</button>
          </form>
        </article>
      ))}
    </div>
  );
}
