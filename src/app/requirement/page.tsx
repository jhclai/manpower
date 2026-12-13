"use client";

import { useState } from "react";
import { Shell, Notice } from "@/components/Shell";
import { Progress, StatusPill } from "@/components/Progress";
import { OUTCOME_LABELS, STAGE_LABELS, STATUS_LABELS } from "@/lib/labels";
import { whatsappLink } from "@/lib/providers/whatsapp-link";
import { supabase } from "@/lib/supabase/client";
import { useData, must, useQueryParam } from "@/lib/useData";
import { fmtDate } from "@/lib/projects";
import type { Profile } from "@/components/Auth";

type Req = { id: string; status: string; skilled_count: number; unskilled_count: number; required_by: string; priority: number; scope_note: string | null;
  projects: { name: string; city: string | null } | null; trades: { name: string } | null };
type Match = { contractor_id: string; contact_name: string; firm_name: string | null; score: number; reliability_pts: number; distance_pts: number;
  capacity_pts: number; availability_pts: number; response_pts: number; in_pipeline: boolean; reason: string };
type Mob = { id: string; stage: string; committed_skilled: number; committed_unskilled: number; commitment_confidence: string;
  next_action: string | null; contractor_id: string;
  contractors: { contact_name: string; firm_name: string | null; phone_e164: string | null; preferred_language: string | null; city: string | null } | null };
type CallRow = { id: string; outcome: keyof typeof OUTCOME_LABELS; summary: string | null; created_at: string; info_confidence: string };

const input = "h-10 rounded-lg border border-[#C9CCD1] bg-white px-2 text-sm";
const AUTHORISED_STAGES = ["rate_finalised", "work_order"];
const int = (v: FormDataEntryValue | null) => { const s = String(v ?? "").trim(); const n = Number(s); return s !== "" && Number.isInteger(n) && n >= 0 ? n : null; };
const str = (f: FormData, k: string, max: number) => String(f.get(k) ?? "").trim().slice(0, max) || null;

function Workspace({ profile, id }: { profile: Profile; id: string }) {
  const [sel, setSel] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ tone: "ok" | "bad"; text: string } | null>(null);
  const [saved, setSaved] = useState(0);
  const fromUrl = useQueryParam("m");
  const current = sel ?? fromUrl ?? null;
  const pick = (m: string) => { setSel(m); setMsg(null); window.history.replaceState(null, "", `?id=${id}&m=${m}`); };

  const { data, error, reload } = useData(async () => {
    const sb = supabase();
    const [req, matches, mobs, prog] = await Promise.all([
      sb.from("requirements").select("id, status, skilled_count, unskilled_count, required_by, priority, scope_note, projects(name, city), trades(name)").eq("id", id).maybeSingle(),
      sb.rpc("match_contractors", { p_requirement: id, p_limit: 30 }),
      sb.from("mobilisations").select("id, stage, committed_skilled, committed_unskilled, commitment_confidence, next_action, contractor_id, contractors(contact_name, firm_name, phone_e164, preferred_language, city)")
        .eq("requirement_id", id).order("updated_at", { ascending: false }),
      sb.from("v_requirement_progress").select("required, committed, verified").eq("requirement_id", id).maybeSingle(),
    ]);
    return { req: must(req) as unknown as Req | null, matches: (must(matches) ?? []) as Match[], pipeline: must(mobs) as unknown as Mob[],
      prog: must(prog) as { required: number; committed: number; verified: number } | null };
  }, [id]);
  const selected = data?.pipeline.find((x) => x.id === current);
  const calls = useData(async () => selected
    ? must(await supabase().from("call_logs").select("id, outcome, summary, created_at, info_confidence").eq("contractor_id", selected.contractor_id).order("created_at", { ascending: false }).limit(5)) as CallRow[]
    : [], [selected?.contractor_id ?? null, saved]);

  if (error) return <Notice tone="bad">{error}</Notice>;
  if (!data) return <p className="text-muted">Loading…</p>;
  const r = data.req;
  if (!r) return <p>Requirement not found, or you do not have access to it.</p>;
  const brief = `${r.trades?.name} work: ${r.skilled_count} skilled + ${r.unskilled_count} unskilled needed at ${r.projects?.name}${r.projects?.city ? ", " + r.projects.city : ""} by ${fmtDate(r.required_by)}. Are you available?`;
  const done = (text: string, err?: { message: string } | null) => { setMsg(err ? { tone: "bad", text: err.message } : { tone: "ok", text }); setSaved((n) => n + 1); reload(); };

  const add = async (c: Match) => {
    const { data: row, error } = await supabase().from("mobilisations")
      .insert({ requirement_id: id, contractor_id: c.contractor_id, owner_id: profile.id, match_score: c.score }).select("id").single();
    if (row) pick(row.id);
    done("Added to pipeline.", error);
  };

  const logCall = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!selected) return;
    const f = new FormData(e.currentTarget);
    const outcome = String(f.get("outcome") ?? "");
    if (!(outcome in OUTCOME_LABELS)) return setMsg({ tone: "bad", text: "Choose a call outcome." });
    const confidence = ["confirmed", "unconfirmed", "estimated"].includes(String(f.get("confidence"))) ? String(f.get("confidence")) : "unconfirmed";
    const nextAt = String(f.get("next_action_at") ?? "");
    const sk = int(f.get("offered_skilled")), un = int(f.get("offered_unskilled"));
    const sb = supabase();
    const { error } = await sb.from("call_logs").insert({
      contractor_id: selected.contractor_id, requirement_id: id, mobilisation_id: selected.id, channel: "phone", outcome, info_confidence: confidence,
      offered_skilled: sk, offered_unskilled: un, expected_reporting_date: str(f, "reporting_date", 10), expected_rate_note: str(f, "rate_note", 300),
      needs_transport: f.get("needs_transport") === "on", needs_accommodation: f.get("needs_accommodation") === "on", needs_advance: f.get("needs_advance") === "on",
      summary: str(f, "summary", 1000), next_action: str(f, "next_action", 200), next_action_at: nextAt ? new Date(nextAt).toISOString() : null,
    });
    if (error) return done("", error);
    // Offered headcount on an interested call becomes the commitment, marked with how sure we are.
    if ((outcome === "interested" || outcome === "partially_interested") && (sk !== null || un !== null)) {
      const { error: e2 } = await sb.from("mobilisations").update({ committed_skilled: sk ?? 0, committed_unskilled: un ?? 0,
        commitment_confidence: confidence, expected_reporting_date: str(f, "reporting_date", 10) }).eq("id", selected.id);
      if (e2) return done("", e2);
    }
    e.currentTarget.reset();
    done("Call outcome saved.");
  };

  const changeStage = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!selected) return;
    const f = new FormData(e.currentTarget);
    const stage = String(f.get("stage")), reason = String(f.get("reason") ?? "").trim();
    if (AUTHORISED_STAGES.includes(stage) && !["project_head", "admin"].includes(profile.role))
      return setMsg({ tone: "bad", text: "Rate and work order stages need the Project Head." });
    if (stage === "dropped" && !reason) return setMsg({ tone: "bad", text: "Give a reason for dropping." });
    const { error } = await supabase().from("mobilisations")
      .update(stage === "dropped" ? { stage, drop_reason: reason } : { stage, pending_reason: reason || null }).eq("id", selected.id);
    done("Stage updated.", error);
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="text-xs uppercase tracking-wide text-muted">{r.projects?.name} · {r.priority === 1 ? "Urgent · " : ""}{STATUS_LABELS[r.status]}</div>
          <h1 className="text-2xl font-bold">{r.trades?.name} · {r.skilled_count} skilled + {r.unskilled_count} unskilled · by {fmtDate(r.required_by)}</h1>
          {r.scope_note && <p className="text-sm text-muted">{r.scope_note}</p>}
        </div>
        {data.prog && <div className="w-full max-w-sm"><Progress {...data.prog} /></div>}
      </div>
      {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}

      <div className="grid gap-4 lg:grid-cols-[3fr_2fr]">
        <div className="flex flex-col gap-4">
          <section className="overflow-hidden rounded-xl border border-line bg-white">
            <h2 className="border-b border-line px-4 py-3 font-semibold">In pipeline ({data.pipeline.length})</h2>
            {data.pipeline.map((p) => (
              <button key={p.id} onClick={() => pick(p.id)} className={`flex w-full items-center justify-between gap-3 border-b border-[#EFEFEB] px-4 py-3 text-left ${p.id === current ? "bg-[#F1F5FE]" : ""}`}>
                <div>
                  <div className="font-semibold">{p.contractors?.contact_name}{p.contractors?.firm_name ? ` · ${p.contractors.firm_name}` : ""}</div>
                  <div className="text-xs text-muted">Committed {p.committed_skilled} + {p.committed_unskilled} ({p.commitment_confidence}){p.next_action ? ` · Next: ${p.next_action}` : ""}</div>
                </div>
                <StatusPill tone={p.stage === "verified" ? "green" : p.stage === "dropped" ? "grey" : "blue"}>{STAGE_LABELS[p.stage]}</StatusPill>
              </button>
            ))}
            {data.pipeline.length === 0 && <p className="px-4 py-3 text-sm text-muted">Add contractors from the ranked list below.</p>}
          </section>

          <section className="overflow-hidden rounded-xl border border-line bg-white">
            <h2 className="border-b border-line px-4 py-3 font-semibold">Ranked contractors</h2>
            {data.matches.filter((x) => !x.in_pipeline).map((c) => (
              <div key={c.contractor_id} className="flex items-start gap-3 border-b border-[#EFEFEB] px-4 py-3">
                <div className="flex h-12 w-12 flex-none items-center justify-center rounded-lg bg-[#E3EAFB] text-lg font-bold text-brand-dark">{Math.round(c.score)}</div>
                <div className="min-w-0 flex-1">
                  <div className="font-semibold">{c.contact_name}{c.firm_name ? ` · ${c.firm_name}` : ""}</div>
                  <div className="text-sm text-[#4A4F57]">{c.reason}</div>
                  <div className="text-xs text-muted">Reliability {c.reliability_pts}/30 · Distance {c.distance_pts}/25 · Capacity {c.capacity_pts}/20 · Availability {c.availability_pts}/15 · Response {c.response_pts}/10</div>
                </div>
                <button onClick={() => add(c)} className="min-h-10 rounded-lg bg-brand px-3 text-sm font-semibold text-white">Add</button>
              </div>
            ))}
            {data.matches.length === 0 && <p className="px-4 py-3 text-sm text-muted">No contractors match this trade yet. Import or add contractors first.</p>}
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

              <form onSubmit={logCall} key={selected.id} className="flex flex-col gap-3">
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

              <form onSubmit={changeStage} key={`s-${selected.id}-${selected.stage}`} className="flex flex-wrap items-end gap-2 border-t border-line pt-3 text-xs text-[#4A4F57]">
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
                {calls.data?.map((c) => (
                  <div key={c.id} className="mb-2 text-sm">
                    <span className="font-semibold">{OUTCOME_LABELS[c.outcome]}</span>
                    <span className="text-muted"> · {new Date(c.created_at).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })} · {c.info_confidence}</span>
                    {c.summary && <div className="text-[#4A4F57]">{c.summary}</div>}
                  </div>
                ))}
                {calls.data?.length === 0 && <p className="text-sm text-muted">No calls yet.</p>}
              </div>
            </>
          )}
        </aside>
      </div>
    </div>
  );
}

function FromUrl({ profile }: { profile: Profile }) {
  const id = useQueryParam("id");
  if (id === undefined) return <p className="text-muted">Loading…</p>;
  if (!id || !/^[0-9a-f-]{36}$/i.test(id)) return <p>No requirement chosen. Open one from the call queue.</p>;
  return <Workspace profile={profile} id={id} />;
}

export default function Page() {
  return <Shell roles={["telecaller", "dgm", "project_head", "admin"]}>{(p) => <FromUrl profile={p} />}</Shell>;
}
