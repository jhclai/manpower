"use client";

import { useActionState, useState } from "react";
import { createRequirement, type FormState } from "../actions";

type Option = { id: string | number; name: string };

function addDays(n: number) {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return d.toISOString().slice(0, 10);
}

function Stepper({ label, hint, name, value, onChange }: { label: string; hint: string; name: string; value: number; onChange: (n: number) => void }) {
  const set = (n: number) => onChange(Math.max(0, Math.min(500, n)));
  return (
    <div className="flex items-center justify-between rounded-xl border border-line bg-white px-4 py-3">
      <div>
        <div className="font-semibold">{label}</div>
        <div className="text-xs text-muted">{hint}</div>
      </div>
      <div className="flex items-center gap-2">
        <button type="button" aria-label={`Fewer ${label}`} onClick={() => set(value - 1)} className="h-11 w-11 rounded-lg border border-[#C9CCD1] bg-white text-2xl">−</button>
        <input name={name} inputMode="numeric" value={value} onChange={(e) => set(Number(e.target.value.replace(/\D/g, "")) || 0)} className="h-11 w-14 text-center text-xl font-bold" aria-label={label} />
        <button type="button" aria-label={`More ${label}`} onClick={() => set(value + 1)} className="h-11 w-11 rounded-lg bg-brand text-2xl text-white">+</button>
      </div>
    </div>
  );
}

export function RequirementForm({ projects, trades }: { projects: Option[]; trades: Option[] }) {
  const [state, action, pending] = useActionState<FormState, FormData>(createRequirement, {});
  const [trade, setTrade] = useState<string | number>("");
  const [skilled, setSkilled] = useState(0);
  const [unskilled, setUnskilled] = useState(0);
  const quick = [
    { label: "In 3 days", value: addDays(3) },
    { label: "In 7 days", value: addDays(7) },
  ];
  const [date, setDate] = useState(quick[1].value);
  const tile = (on: boolean) =>
    `min-h-12 rounded-lg border px-2 text-sm font-semibold ${on ? "border-brand bg-brand text-white" : "border-[#C9CCD1] bg-white"}`;

  return (
    <form action={action} className="flex flex-col gap-5 pb-28">
      {projects.length > 1 ? (
        <label className="flex flex-col gap-2 text-sm font-semibold text-[#4A4F57]">
          Project
          <select name="project_id" required className="h-12 rounded-lg border border-[#C9CCD1] bg-white px-3 text-base">
            {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </label>
      ) : (
        <input type="hidden" name="project_id" value={projects[0]?.id ?? ""} />
      )}

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-semibold text-[#4A4F57]">1. Trade</legend>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {trades.map((t) => (
            <button type="button" key={t.id} onClick={() => setTrade(t.id)} className={tile(trade === t.id)} aria-pressed={trade === t.id}>
              {t.name}
            </button>
          ))}
        </div>
        <input type="hidden" name="trade_id" value={trade} />
      </fieldset>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-semibold text-[#4A4F57]">2. Workers needed</legend>
        <Stepper label="Skilled" hint="Mason, fitter, carpenter" name="skilled" value={skilled} onChange={setSkilled} />
        <Stepper label="Unskilled" hint="Helpers" name="unskilled" value={unskilled} onChange={setUnskilled} />
      </fieldset>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-semibold text-[#4A4F57]">3. Needed at site by</legend>
        <div className="grid grid-cols-3 gap-2">
          {quick.map((q) => (
            <button type="button" key={q.label} onClick={() => setDate(q.value)} className={tile(date === q.value)}>{q.label}</button>
          ))}
          <input type="date" name="required_by" value={date} min={addDays(0)} onChange={(e) => setDate(e.target.value)} className="min-h-12 rounded-lg border border-[#C9CCD1] bg-white px-2 text-sm" aria-label="Pick date" />
        </div>
      </fieldset>

      <label className="flex items-center gap-3 text-sm font-semibold">
        <input type="checkbox" name="urgent" className="h-5 w-5" /> Urgent
      </label>

      <label className="flex flex-col gap-2 text-sm font-semibold text-[#4A4F57]">
        4. Note (optional)
        <input name="note" maxLength={500} placeholder="e.g. 4th floor slab, aluminium formwork" className="h-12 rounded-lg border border-[#C9CCD1] bg-white px-3 text-base font-normal" />
      </label>

      <div className="fixed inset-x-0 bottom-0 border-t border-line bg-white p-4">
        <div className="mx-auto flex max-w-xl flex-col gap-2">
          {state.error && <p role="alert" className="text-sm font-semibold text-bad">{state.error}</p>}
          <button disabled={pending} className="h-13 rounded-xl bg-brand py-3 text-base font-semibold text-white disabled:opacity-60">
            {pending ? "Sending…" : "Send for Project Head approval"}
          </button>
        </div>
      </div>
    </form>
  );
}
