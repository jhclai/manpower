"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireProfile } from "@/lib/session";

export type FormState = { error?: string };

export async function createRequirement(_prev: FormState, formData: FormData): Promise<FormState> {
  const { supabase } = await requireProfile(["site_engineer", "dgm", "project_head", "management", "admin"]);
  const skilled = Number(formData.get("skilled") ?? 0);
  const unskilled = Number(formData.get("unskilled") ?? 0);
  const projectId = String(formData.get("project_id") ?? "");
  const tradeId = Number(formData.get("trade_id") ?? 0);
  const requiredBy = String(formData.get("required_by") ?? "");

  if (!projectId) return { error: "Choose the project." };
  if (!tradeId) return { error: "Choose a trade." };
  if (!Number.isInteger(skilled) || !Number.isInteger(unskilled) || skilled < 0 || unskilled < 0)
    return { error: "Worker counts must be whole numbers." };
  if (skilled + unskilled === 0) return { error: "Add at least one worker." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(requiredBy)) return { error: "Choose the date workers are needed by." };

  const { error } = await supabase.from("requirements").insert({
    project_id: projectId,
    trade_id: tradeId,
    skilled_count: skilled,
    unskilled_count: unskilled,
    required_by: requiredBy,
    priority: formData.get("urgent") ? 1 : 2,
    scope_note: String(formData.get("note") ?? "").slice(0, 500) || null,
    status: "pending_approval",
  });
  if (error) return { error: "Could not save: " + error.message };
  revalidatePath("/site");
  redirect("/site?sent=1");
}
