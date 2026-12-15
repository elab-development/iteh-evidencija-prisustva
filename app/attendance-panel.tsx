export function AttendancePanel() {
  return (
    <section className="mt-8 flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h2 className="text-lg font-semibold">Pregled i izmena prisustva</h2>
        <p className="mt-1 text-sm text-slate-600">Podaci i dostupne izmene zavise od vaše korisničke uloge.</p>
      </div>
      <a href="/attendance" className="inline-flex items-center justify-center rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-700">
        Otvori evidenciju
      </a>
    </section>
  );
}
