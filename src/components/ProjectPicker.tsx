"use client";

export type PickProject = { id: string; name: string; city: string | null; entity: string | null };

/** Compact checkbox list of projects, grouped by entity. */
export function ProjectPicker({ projects, value, onChange }: { projects: PickProject[]; value: Set<string>; onChange: (v: Set<string>) => void }) {
  const groups = new Map<string, PickProject[]>();
  for (const p of projects) { const k = p.entity ?? "No entity"; groups.set(k, [...(groups.get(k) ?? []), p]); }
  const toggle = (id: string) => { const n = new Set(value); if (n.has(id)) n.delete(id); else n.add(id); onChange(n); };
  if (projects.length === 0) return <p className="text-sm text-muted">No active projects yet. Add one under Projects.</p>;
  return (
    <div className="max-h-64 overflow-y-auto rounded-lg border border-line p-2">
      {[...groups].map(([entity, rows]) => (
        <div key={entity} className="mb-2">
          <div className="px-1 text-xs font-bold uppercase tracking-wide text-muted">{entity}</div>
          <div className="grid gap-x-4 sm:grid-cols-2">
            {rows.map((p) => (
              <label key={p.id} className="flex items-center gap-2 rounded px-1 py-1 text-sm hover:bg-paper">
                <input type="checkbox" checked={value.has(p.id)} onChange={() => toggle(p.id)} />
                <span>{p.name}{p.city ? <span className="text-muted"> · {p.city}</span> : null}</span>
              </label>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
