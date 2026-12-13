import Link from "next/link";
import { notFound } from "next/navigation";
import { requireProfile } from "@/lib/session";
import { Progress, StatusPill } from "@/components/Progress";
import { OUTCOME_LABELS, STAGE_LABELS } from "@/lib/labels";
import { whatsappLink } from "@/lib/providers/whatsapp-link";
import { addToPipeline, changeStage, logCall } from "./actions";

type Match = {
  contractor_id: string; contact_name: string; firm_name: string | null; city: string | null; score: number;
  reliability_pts: number; distance_pts: number; capacity_pts: number; availability_pts: number; response_pts: number;
  in_pipeline: boolean; reason: string;
};
type Mob = {
  id: string; stage: string; committed_skilled: number; committed_unskilled: number; commitment_confidence: string;
  next_action: string | null; next_action_at: string | null; contractor_id: string;
  contractors: { contact_name: string; firm_name: string | null; phone_e164: string | null; preferred_language: string | null; city: string | null } | null;
};
type CallRow = { id: string; outcome: string; summary: string | null; created_at: string; info_confidence: string };

const input = "h-10 rounded-lg border border-[#C9CCD1] bg-white px-2 text-sm";

export default async function RequirementWorkspace({ params, searchParams }: PageProps<"/requirements/[id]">) {
  const { supabase } = await requireProfile(["telecaller", "dgm", "project_head", "management", "admin"]);
  const { id } = await params;
  const { m } = await searchParams;
  const { data: req } = await supabase.from("requirements")
    .select("id, status, skilled_count, unskilled_count, required_by, priority, scope_note, projects(name, city), trades(name)")
    .eq("id", id).single();
  if (!req) notFound();
  const r = req as unknown as { id: string; status: string; skilled_count: number; unskilled_count: number; required_by: string; priority: number; scope_note: string | null; projects: { name: string; city: string | null } | null; trades: { name: string } | null };

  const [{ data: matches }, { data: mobs }, { data: prog }] = await Promise.all([
    supabase.rpc("match_contractors", { p_requirement: id, p_limit: 30 }),
    supabase.from("mobilisations")
      .select("id, stage, committed_skilled, committed_unskilled, commitment_confidence, next_action, next_action_at, contractor_id, contractors(contact_name, firm_name, phone_e164, preferred_language, city)")
      .eq("requirement_id", id).order("updated_at", { ascending: false }),
    supabase.from("v_requirement_progress").select("required, committed, verified").eq("requirement_id", id).single(),
  ]);
  const pipeline = (mobs ?? []) as unknown as Mob[];
  const selected = pipeline.find((x) => x.id === m);
  const { data: calls } = selected
    ? await supabase.from("call_logs").select("id, outcome, summary, created_at, info_confidence").eq("contractor_id", selected.contractor_id).order("created_at", { ascending: false }).limit(5)
    : { data: [] };
  const brief = `${r.trades?.name} work: ${r.skilled_count} skilled + ${r.unskilled_count} unskilled needed at ${r.projects?.name}${r.projects?.city ? ", " + r.projects.city : ""} by ${new Date(r.required_by).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}. Are you available?`;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="text-xs uppercase tracking-wide text-muted">{r.projects?.name} · {r.priority === 1 ? "Urgent · " : ""}{r.status}</div>
          <h1 className="text-2xl font-bold">{r.trades?.name} · {r.skilled_count} skilled + {r.unskilled_count} unskilled · by {new Date(r.required_by).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</h1>
          {r.scope_note && <p className="text-sm text-muted">{r.scope_note}</p>}
        </div>
        {prog && <div className="w-full max-w-sm"><Progress required={prog.required} committed={prog.committed} verified={prog.verified} /></div>}
      </div>

      <div className="grid gap-4 lg:grid-cols-[3fr_2fr]">
        <div className="flex flex-col gap-4">
          <section className="overflow-hidden rounded-xl border border-line bg-white">
            <h2 className="border-b border-line px-4 py-3 font-semibold">In pipeline ({pipeline.length})</h2>
            {pipeline.map((p) => (
              <Link key={p.id} href={`?m=${p.id}`} className={`flex items-center justify-between gap-3 border-b border-[#EFEFEB] px-4 py-3 ${p.id === m ? "bg-[#F1F5FE]" : ""}`}>
                <div>
                  <div className="font-semibold">{p.contractors?.contact_name}{p.contractors?.firm_name ? ` · ${p.contractors.firm_name}` : ""}</div>
                  <div className="text-xs text-muted">Committed {p.committed_skilled} + {p.committed_unskilled} ({p.commitment_confidence}){p.next_action ? ` · Next: ${p.next_action}` : ""}</div>
                </div>
                <StatusPill tone={p.stage === "verified" ? "green" : p.stage === "dropped" ? "grey" : "blue"}>{STAGE_LABELS[p.stage]}</StatusPill>
              </Link>
            ))}
            {pipeline.length === 0 && <p className="px-4 py-3 text-sm text-muted">Add contractors from the ranked list below.</p>}
          </section>

          <section className="overflow-hidden rounded-xl border border-line bg-white">
            <h2 className="border-b border-line px-4 py-3 font-semibold">Ranked contractors</h2>
            {((matches ?? []) as Match[]).filter((x) => !x.in_pipeline).map((c) => (
              <div key={c.contractor_id} className="flex items-start gap-3 border-b border-[#EFEFEB] px-4 py-3">
                <div className="flex h-12 w-12 flex-none items-center justify-center rounded-lg bg-[#E3EAFB] text-lg font-bold text-brand-dark">{Math.round(c.score)}</div>
                <div className="min-w-0 flex-1">
                  <div className="font-semibold">{c.contact_name}{c.firm_name ? ` · ${c.firm_name}` : ""}</div>
                  <div className="text-sm text-[#4A4F57]">{c.reason}</div>
                  <div className="text-xs text-muted">Reliability {c.reliability_pts}/30 · Distance {c.distance_pts}/25 · Capacity {c.capacity_pts}/20 · Availability {c.availability_pts}/15 · Response {c.response_pts}/10</div>
                </div>
                <form action={addToPipeline}>
                  <input type="hidden" name="requirement_id" value={id} />
                  <input type="hidden" name="contractor_id" value={c.contractor_id} />
                  <input type="hidden" name="score" value={c.score} />
                  <button className="min-h-10 rounded-lg bg-brand px-3 text-sm font-semibold text-white">Add</button>
                </form>
              </div>
            ))}
            {!matches?.length && <p className="px-4 py-3 text-sm text-muted">No contractors match this trade yet. Import or add contractors first.</p>}
          </section>
        </div>

        <aside className="flex flex-col gap-4 rounded-xl border border-line bg-white p-4 lg:sticky lg:top-4 lg:self-start">
          {!selected ? (
            <p className="text-sm text-muted">Pick a contractor in the pipeline to call and record the outcome.</p>
          ) : (
            <>
              <div>
                <h2 className="text-lg font-semibold">{selected.contractors?.contact_name}</h2>
                <div className="text-xs text-muted">{selected.contractors?.city ?? "Location unknown"} · {selected.contractors?.preferred_language ?? "language not captured"} · {STAGE_LABELS[selected.stage]}</div>
              </div>
              {selected.contractors?.phone_e164 ? (
                <div className="flex gap-2">
                  <a href={`tel:${selected.contractors.phone_e164}`} className="flex h-11 flex-1 items-center justify-center rounded-lg bg-brand font-semibold text-white">Call</a>
                  <a href={whatsappLink(selected.contractors.phone_e164, brief)} target="_blank" rel="noopener noreferrer" className="flex h-11 flex-1 items-center justify-center rounded-lg border border-[#14632F] font-semibold text-[#14632F]">WhatsApp details</a>
                </div>
              ) : <p className="text-sm text-bad">No phone number on record.</p>}

              <form action={logCall} className="flex flex-col gap-3">
                <input type="hidden" name="requirement_id" value={id} />
                <input type="hidden" name="mobilisation_id" value={selected.id} />
                <input type="hidden" name="contractor_id" value={selected.contractor_id} />
                <fieldset>
                  <legend className="mb-2 text-sm font-semibold text-[#4A4F57]">Call outcome</legend>
                  <div className="flex flex-wrap gap-1.5">
                    {Object.entries(OUTCOME_LABELS).map(([k, label]) => (
                      <label key={k} className="cursor-pointer rounded-full border border-[#C9CCD1] px-3 py-1.5 text-xs font-semibold has-[:checked]:border-brand has-[:checked]:bg-brand has-[:checked]:text-white">
                        <input type="radio" name="outcome" value={k} required className="sr-only" />{label}
                      </label>
                    ))}
                  </div>
                </fieldset>
                <div className="grid grid-cols-2 gap-2 text-xs text-[#4A4F57]">
                  <label className="flex flex-col gap-1">Skilled offered<input name="offered_skilled" inputMode="numeric" className={input} /></label>
                  <label className="flex flex-col gap-1">Unskilled offered<input name="offered_unskilled" inputMode="numeric" className={input} /></label>
                  <label className="flex flex-col gap-1">Can report by<input type="date" name="reporting_date" className={input} /></label>
                  <label className="flex flex-col gap-1">Information is
                    <select name="confidence" className={input} defaultValue="unconfirmed">
                      <option value="confirmed">Confirmed</option><option value="unconfirmed">Unconfirmed</option><option value="estimated">Estimated</option>
                    </select>
                  </label>
                  <label className="col-span-2 flex flex-col gap-1">Rate expectation (note only, no commitment)<input name="rate_note" maxLength={300} className={input} /></label>
                  <div className="col-span-2 flex flex-wrap gap-3 text-sm">
                    <label className="flex items-center gap-1"><input type="checkbox" name="needs_transport" /> Transport</label>
                    <label className="flex items-center gap-1"><input type="checkbox" name="needs_accommodation" /> Accommodation</label>
                    <label className="flex items-center gap-1"><input type="checkbox" name="needs_advance" /> Advance</label>
                  </div>
                  <label className="col-span-2 flex flex-col gap-1">Summary<textarea name="summary" rows={2} maxLength={1000} className="rounded-lg border border-[#C9CCD1] p-2 text-sm" /></label>
                  <label className="flex flex-col gap-1">Next action<input name="next_action" placeholder="e.g. Arrange site visit" className={input} /></label>
                  <label className="flex flex-col gap-1">Due<input type="datetime-local" name="next_action_at" className={input} /></label>
                </div>
                <button className="h-11 rounded-lg bg-ink font-semibold text-white">Save outcome</button>
              </form>

              <form action={changeStage} className="flex flex-wrap items-end gap-2 border-t border-line pt-3 text-xs text-[#4A4F57]">
                <input type="hidden" name="requirement_id" value={id} />
                <input type="hidden" name="mobilisation_id" value={selected.id} />
                <label className="flex flex-col gap-1">Move to stage
                  <select name="stage" defaultValue={selected.stage === "verified" ? "reported" : selected.stage} className={input}>
                    {Object.entries(STAGE_LABELS).filter(([k]) => k !== "verified").map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                  </select>
                </label>
                <label className="flex flex-1 flex-col gap-1">Reason / note<input name="reason" placeholder="Required when dropping" className={input} /></label>
                <button className="h-10 rounded-lg border border-ink px-3 font-semibold text-ink">Update</button>
              </form>

              <div className="border-t border-line pt-3">
                <h3 className="mb-2 text-sm font-semibold">Recent calls</h3>
                {((calls ?? []) as CallRow[]).map((c) => (
                  <div key={c.id} className="mb-2 text-sm">
                    <span className="font-semibold">{OUTCOME_LABELS[c.outcome as keyof typeof OUTCOME_LABELS]}</span>
                    <span className="text-muted"> · {new Date(c.created_at).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })} · {c.info_confidence}</span>
                    {c.summary && <div className="text-[#4A4F57]">{c.summary}</div>}
                  </div>
                ))}
                {!calls?.length && <p className="text-sm text-muted">No calls yet.</p>}
              </div>
            </>
          )}
        </aside>
      </div>
    </div>
  );
}
