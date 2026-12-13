"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireProfile } from "@/lib/session";
import { OUTCOME_LABELS } from "@/lib/labels";

const HO = ["telecaller", "dgm", "project_head", "management", "admin"] as const;
const STAGES = ["identified", "contacted", "interested", "site_visit", "rate_finalised", "work_order", "travel_confirmed", "mobilised", "reported", "dropped"];
// Commercial stages need someone with authority; telecallers cannot set them.
const AUTHORISED_STAGES = ["rate_finalised", "work_order"];

function int(v: FormDataEntryValue | null) {
  const n = Number(v);
  return Number.isInteger(n) && n >= 0 ? n : null;
}

export async function addToPipeline(formData: FormData) {
  const { supabase, profile } = await requireProfile([...HO]);
  const requirementId = String(formData.get("requirement_id"));
  const contractorId = String(formData.get("contractor_id"));
  const { data, error } = await supabase.from("mobilisations")
    .insert({ requirement_id: requirementId, contractor_id: contractorId, owner_id: profile.id, match_score: Number(formData.get("score")) || null })
    .select("id").single();
  if (error) throw new Error(error.message);
  revalidatePath(`/requirements/${requirementId}`);
  redirect(`/requirements/${requirementId}?m=${data.id}`);
}

export async function logCall(formData: FormData) {
  const { supabase } = await requireProfile([...HO]);
  const requirementId = String(formData.get("requirement_id"));
  const mobilisationId = String(formData.get("mobilisation_id"));
  const outcome = String(formData.get("outcome"));
  if (!(outcome in OUTCOME_LABELS)) throw new Error("Choose a call outcome");
  const nextAt = String(formData.get("next_action_at") ?? "");
  const { error } = await supabase.from("call_logs").insert({
    contractor_id: String(formData.get("contractor_id")),
    requirement_id: requirementId,
    mobilisation_id: mobilisationId,
    channel: formData.get("channel") === "whatsapp" ? "whatsapp" : "phone",
    outcome,
    info_confidence: ["confirmed", "unconfirmed", "estimated"].includes(String(formData.get("confidence"))) ? String(formData.get("confidence")) : "unconfirmed",
    offered_skilled: int(formData.get("offered_skilled")),
    offered_unskilled: int(formData.get("offered_unskilled")),
    expected_reporting_date: String(formData.get("reporting_date") ?? "") || null,
    expected_rate_note: String(formData.get("rate_note") ?? "").slice(0, 300) || null,
    needs_transport: formData.get("needs_transport") === "on",
    needs_accommodation: formData.get("needs_accommodation") === "on",
    needs_advance: formData.get("needs_advance") === "on",
    summary: String(formData.get("summary") ?? "").slice(0, 1000) || null,
    next_action: String(formData.get("next_action") ?? "").slice(0, 200) || null,
    next_action_at: nextAt ? new Date(nextAt).toISOString() : null,
  });
  if (error) throw new Error(error.message);

  // Offered headcount on an interested call becomes the (unconfirmed unless stated) commitment.
  const sk = int(formData.get("offered_skilled")), un = int(formData.get("offered_unskilled"));
  if ((outcome === "interested" || outcome === "partially_interested") && (sk !== null || un !== null)) {
    await supabase.from("mobilisations").update({
      committed_skilled: sk ?? 0,
      committed_unskilled: un ?? 0,
      commitment_confidence: String(formData.get("confidence") ?? "unconfirmed"),
      expected_reporting_date: String(formData.get("reporting_date") ?? "") || null,
    }).eq("id", mobilisationId);
  }
  revalidatePath(`/requirements/${requirementId}`);
}

export async function changeStage(formData: FormData) {
  const { supabase, profile } = await requireProfile([...HO]);
  const requirementId = String(formData.get("requirement_id"));
  const stage = String(formData.get("stage"));
  if (!STAGES.includes(stage)) throw new Error("Unknown stage");
  if (AUTHORISED_STAGES.includes(stage) && !["project_head", "management", "admin"].includes(profile.role))
    throw new Error("Rate and work order stages need a Project Head or Management");
  const reason = String(formData.get("reason") ?? "").trim();
  const { error } = await supabase.from("mobilisations")
    .update(stage === "dropped" ? { stage, drop_reason: reason } : { stage, pending_reason: reason || null })
    .eq("id", String(formData.get("mobilisation_id")));
  if (error) throw new Error(error.message);
  revalidatePath(`/requirements/${requirementId}`);
}
