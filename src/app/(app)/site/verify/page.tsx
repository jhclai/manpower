import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireProfile } from "@/lib/session";
import { StatusPill } from "@/components/Progress";
import { STAGE_LABELS } from "@/lib/labels";

const VERIFIERS = ["site_engineer", "dgm", "project_head", "admin"] as const;

async function verify(formData: FormData) {
  "use server";
  const { supabase, profile } = await requireProfile([...VERIFIERS]);
  const sk = Number(formData.get("reported_skilled"));
  const un = Number(formData.get("reported_unskilled"));
  if (![sk, un].every((n) => Number.isInteger(n) && n >= 0)) redirect("/site/verify?error=count");
  const { error } = await supabase.from("site_verifications").insert({
    mobilisation_id: String(formData.get("mobilisation_id")),
    reported_skilled: sk,
    reported_unskilled: un,
    verified_by: profile.id,
    remarks: String(formData.get("remarks") ?? "").slice(0, 500) || null,
  });
  if (error) redirect("/site/verify?error=save");
  revalidatePath("/site/verify");
  redirect("/site/verify?done=1");
}

type Mob = {
  id: string; stage: string; committed_skilled: number; committed_unskilled: number; expected_reporting_date: string | null;
  contractors: { contact_name: string; firm_name: string | null } | null;
  requirements: { project_id: string; trades: { name: string } | null; projects: { name: string } | null } | null;
};

export default async function VerifyPage({ searchParams }: PageProps<"/site/verify">) {
  const { supabase, profile } = await requireProfile([...VERIFIERS]);
  const { done, error } = await searchParams;
  const { data: mine } = await supabase.from("project_members").select("project_id").eq("user_id", profile.id);
  const ids = new Set((mine ?? []).map((x) => x.project_id));
  const { data } = await supabase.from("mobilisations")
    .select("id, stage, committed_skilled, committed_unskilled, expected_reporting_date, contractors(contact_name, firm_name), requirements(project_id, trades(name), projects(name))")
    .in("stage", ["travel_confirmed", "mobilised", "reported", "verified"])
    .order("expected_reporting_date", { ascending: true, nullsFirst: false });
  const rows = ((data ?? []) as unknown as Mob[]).filter((x) => x.requirements && ids.has(x.requirements.project_id));

  return (
    <div className="mx-auto flex max-w-xl flex-col gap-4">
      <h1 className="text-2xl font-bold">Verify arrival</h1>
      <p className="text-sm text-muted">Count the workers physically present today. Only this count is treated as mobilised.</p>
      {done && <p role="status" className="rounded-xl bg-[#E3F4E8] p-3 text-sm font-semibold text-[#14632F]">Headcount saved.</p>}
      {error && <p role="alert" className="rounded-xl bg-[#FCE8E8] p-3 text-sm font-semibold text-bad">Could not save. Check the numbers and try again.</p>}
      {rows.length === 0 && <p className="text-muted">No gangs due at your projects.</p>}
      {rows.map((m) => (
        <form key={m.id} action={verify} className="flex flex-col gap-3 rounded-xl border border-line bg-white p-4">
          <input type="hidden" name="mobilisation_id" value={m.id} />
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="font-semibold">{m.contractors?.firm_name ?? m.contractors?.contact_name}</div>
              <div className="text-xs text-muted">{m.requirements?.trades?.name} · {m.requirements?.projects?.name}{m.expected_reporting_date ? ` · due ${new Date(m.expected_reporting_date).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}` : ""}</div>
            </div>
            <StatusPill tone={m.stage === "verified" ? "green" : "amber"}>{STAGE_LABELS[m.stage]}</StatusPill>
          </div>
          <div className="text-sm">Committed: <b>{m.committed_skilled}</b> skilled, <b>{m.committed_unskilled}</b> unskilled</div>
          <div className="grid grid-cols-2 gap-2">
            <label className="flex flex-col gap-1 text-sm font-semibold">Skilled present
              <input name="reported_skilled" inputMode="numeric" required pattern="[0-9]*" defaultValue={0} className="h-12 rounded-lg border border-[#C9CCD1] px-3 text-xl font-bold" />
            </label>
            <label className="flex flex-col gap-1 text-sm font-semibold">Unskilled present
              <input name="reported_unskilled" inputMode="numeric" required pattern="[0-9]*" defaultValue={0} className="h-12 rounded-lg border border-[#C9CCD1] px-3 text-xl font-bold" />
            </label>
          </div>
          <input name="remarks" placeholder="Remarks (optional)" className="h-11 rounded-lg border border-[#C9CCD1] px-3" />
          <button className="h-12 rounded-xl bg-ok font-semibold text-white">Confirm verified headcount</button>
        </form>
      ))}
    </div>
  );
}
