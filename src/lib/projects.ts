"use client";

import { supabase } from "@/lib/supabase/client";

/** Projects the user works on: member of, or named Project Head. */
export async function myProjectIds(userId: string) {
  const sb = supabase();
  const [{ data: m }, { data: h }] = await Promise.all([
    sb.from("project_members").select("project_id").eq("user_id", userId),
    sb.from("projects").select("id").eq("project_head_id", userId),
  ]);
  return [...new Set([...(m ?? []).map((x: { project_id: string }) => x.project_id), ...(h ?? []).map((x: { id: string }) => x.id)])];
}
export const NO_ID = "00000000-0000-0000-0000-000000000000";

export const PROJECT_STATUS: Record<string, { label: string; tone: "amber" | "blue" | "grey" }> = {
  mobilization: { label: "Mobilization", tone: "amber" },
  ongoing: { label: "Ongoing", tone: "blue" },
  completed: { label: "Completed", tone: "grey" },
};

export const fmtDate = (d: string) => new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
