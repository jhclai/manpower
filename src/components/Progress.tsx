/** Required vs committed vs verified headcount. Verified is the only number that counts as mobilised. */
export function Progress({ required, committed, verified }: { required: number; committed: number; verified: number }) {
  const pct = (n: number) => (required > 0 ? Math.min(100, (n / required) * 100) : 0);
  const v = pct(verified);
  const c = Math.max(0, pct(committed) - v);
  return (
    <div className="flex flex-col gap-1">
      <div className="flex h-3 overflow-hidden rounded-full bg-line" role="img" aria-label={`${verified} verified, ${committed} committed of ${required}`}>
        <div className="bg-ok" style={{ width: `${v}%` }} />
        <div className="bg-[#E8A33D]" style={{ width: `${c}%` }} />
      </div>
      <div className="text-xs text-muted">
        <span className="font-semibold text-ok">{verified} verified</span> · {committed} committed · {required} needed
      </div>
    </div>
  );
}

export function StatusPill({ tone, children }: { tone: "grey" | "amber" | "green" | "red" | "blue"; children: React.ReactNode }) {
  const tones = {
    grey: "bg-[#F0F0EC] text-[#4A4F57]",
    amber: "bg-[#FDF0DC] text-warn",
    green: "bg-[#E3F4E8] text-[#14632F]",
    red: "bg-[#FCE8E8] text-bad",
    blue: "bg-[#E3EAFB] text-brand-dark",
  };
  return <span className={`whitespace-nowrap rounded-full px-2 py-1 text-xs font-semibold ${tones[tone]}`}>{children}</span>;
}
