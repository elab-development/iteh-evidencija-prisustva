export type AttendanceStatus = "present" | "absent" | "excused" | "unrecorded";

const statusCopy: Record<AttendanceStatus, { label: string; style: string }> = {
  present: { label: "Prisutan", style: "bg-emerald-50 text-emerald-800 ring-emerald-600/20" },
  absent: { label: "Odsutan", style: "bg-rose-50 text-rose-800 ring-rose-600/20" },
  excused: { label: "Opravdano", style: "bg-amber-50 text-amber-800 ring-amber-600/20" },
  unrecorded: { label: "Nije evidentirano", style: "bg-slate-100 text-slate-700 ring-slate-500/20" },
};

export function StatusBadge({ status }: { status: AttendanceStatus }) {
  const copy = statusCopy[status];
  return <span className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${copy.style}`}>{copy.label}</span>;
}

export function AttendanceStat({ label, count, color }: { label: string; count: number | string; color: string }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <p className="text-sm text-slate-600">{label}</p>
      <p className={`mt-1 text-2xl font-bold ${color}`} aria-live="polite">{count}</p>
    </div>
  );
}
