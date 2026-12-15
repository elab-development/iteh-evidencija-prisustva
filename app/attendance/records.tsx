"use client";

import { useEffect, useMemo, useState } from "react";
import { AttendanceStat, StatusBadge, type AttendanceStatus } from "./components";

type RecordRow = {
  scheduleEntryId: string;
  employeeId: string;
  fullName: string;
  departmentId: string;
  department: string;
  activityId: string;
  activity: string;
  startsAt: string;
  endsAt: string;
  status: Exclude<AttendanceStatus, "unrecorded"> | null;
};

type FilterOptions = {
  departments: { id: string; name: string }[];
  activities: { id: string; name: string }[];
};

type ResponseData = { records: RecordRow[]; filters: FilterOptions };
type LoadState = { status: "loading" } | { status: "error"; message: string } | { status: "ready"; data: ResponseData };
type Filters = { employee: string; departmentId: string; activityId: string; from: string; to: string; status: string };

const initialFilters: Filters = { employee: "", departmentId: "", activityId: "", from: "", to: "", status: "" };
const dateTimeFormatter = new Intl.DateTimeFormat("sr-Latn-RS", {
  timeZone: "Europe/Belgrade", dateStyle: "medium", timeStyle: "short",
});

function labelFor(status: RecordRow["status"]): AttendanceStatus {
  return status ?? "unrecorded";
}

async function responseError(response: Response) {
  const body: unknown = await response.json().catch(() => null);
  return body && typeof body === "object" && "error" in body && typeof body.error === "string"
    ? body.error
    : "Zahtev nije uspeo. Pokušajte ponovo.";
}

export function AttendanceRecords({ roleCode }: { roleCode: string }) {
  const [filters, setFilters] = useState<Filters>(initialFilters);
  const [state, setState] = useState<LoadState>({ status: "loading" });
  const [refresh, setRefresh] = useState(0);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ kind: "success" | "error"; text: string } | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setState({ status: "loading" });
      const params = new URLSearchParams();
      for (const [key, value] of Object.entries(filters)) {
        if (value.trim()) params.set(key, value.trim());
      }
      try {
        const response = await fetch(`/api/attendance/records?${params}`, {
          signal: controller.signal,
          cache: "no-store",
        });
        if (!response.ok) throw new Error(await responseError(response));
        const data: ResponseData = await response.json();
        if (!controller.signal.aborted) setState({ status: "ready", data });
      } catch (error) {
        if (!controller.signal.aborted) {
          setState({ status: "error", message: error instanceof Error ? error.message : "Evidencija nije mogla da se učita." });
        }
      }
    }, 250);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [filters, refresh]);

  const rows = state.status === "ready" ? state.data.records : [];
  const counts = useMemo(() => rows.reduce((total, row) => {
    total[labelFor(row.status)].add(row.employeeId);
    return total;
  }, {
    present: new Set<string>(), absent: new Set<string>(),
    excused: new Set<string>(), unrecorded: new Set<string>(),
  }), [rows]);

  function changeFilter(name: keyof Filters, value: string) {
    setFilters((current) => ({ ...current, [name]: value }));
    setNotice(null);
  }

  async function updateStatus(row: RecordRow, value: AttendanceStatus) {
    setSavingId(row.scheduleEntryId);
    setNotice(null);
    try {
      const clearing = value === "unrecorded";
      const response = await fetch("/api/attendance", {
        method: clearing ? "DELETE" : "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(clearing
          ? { scheduleEntryId: row.scheduleEntryId }
          : { scheduleEntryId: row.scheduleEntryId, status: value }),
      });
      if (!response.ok) throw new Error(await responseError(response));
      setNotice({ kind: "success", text: "Promena prisustva je sačuvana." });
      setRefresh((current) => current + 1);
    } catch (error) {
      setNotice({ kind: "error", text: error instanceof Error ? error.message : "Promena nije sačuvana." });
    } finally {
      setSavingId(null);
    }
  }

  const options = state.status === "ready" ? state.data.filters : { departments: [], activities: [] };

  return (
    <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <header className="mb-7">
        <a href="/" className="text-sm font-medium text-slate-600 hover:text-slate-950">← Početna</a>
        <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-sm font-semibold uppercase tracking-wide text-indigo-700">Evidencija zaposlenih</p>
            <h1 className="mt-1 text-3xl font-bold tracking-tight sm:text-4xl">Pregled prisustva</h1>
          </div>
          <p className="max-w-xl text-sm text-slate-600">
            {roleCode === "administrator" ? "Pregledate evidenciju svih zaposlenih." : roleCode === "manager" ? "Pregledate evidenciju zaposlenih iz svog odeljenja." : "Pregledate samo svoju evidenciju prisustva."}
          </p>
        </div>
      </header>

      <section aria-label="Statistika filtrirane evidencije" className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <AttendanceStat label="Prisutan" count={state.status === "ready" ? counts.present.size : "—"} color="text-emerald-700" />
        <AttendanceStat label="Odsutan" count={state.status === "ready" ? counts.absent.size : "—"} color="text-rose-700" />
        <AttendanceStat label="Nije evidentirano" count={state.status === "ready" ? counts.unrecorded.size : "—"} color="text-slate-700" />
        <AttendanceStat label="Opravdano" count={state.status === "ready" ? counts.excused.size : "—"} color="text-amber-700" />
      </section>
      <p className="-mt-4 mb-5 text-xs text-slate-500">Broj zaposlenih po statusu u zapisima koji odgovaraju izabranim filterima.</p>

      <section className="mb-6 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5" aria-label="Filteri evidencije">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-semibold">Pretraga i filteri</h2>
            <p className="mt-1 text-sm text-slate-500">Filteri mogu da se kombinuju.</p>
          </div>
          <button type="button" onClick={() => { setFilters(initialFilters); setNotice(null); }} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold hover:bg-slate-50">Poništi filtere</button>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-6">
          <label className="xl:col-span-2">
            <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">Zaposleni</span>
            <input value={filters.employee} onChange={(event) => changeFilter("employee", event.target.value)} placeholder="Ime i prezime" className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100" />
          </label>
          <label>
            <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">Odeljenje</span>
            <select value={filters.departmentId} onChange={(event) => changeFilter("departmentId", event.target.value)} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm">
              <option value="">Sva odeljenja</option>
              {options.departments.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
          </label>
          <label>
            <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">Aktivnost</span>
            <select value={filters.activityId} onChange={(event) => changeFilter("activityId", event.target.value)} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm">
              <option value="">Sve aktivnosti</option>
              {options.activities.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
          </label>
          <label>
            <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">Datum od</span>
            <input type="date" value={filters.from} max={filters.to || undefined} onChange={(event) => changeFilter("from", event.target.value)} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm" />
          </label>
          <label>
            <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">Datum do</span>
            <input type="date" value={filters.to} min={filters.from || undefined} onChange={(event) => changeFilter("to", event.target.value)} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm" />
          </label>
          <label>
            <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">Status</span>
            <select value={filters.status} onChange={(event) => changeFilter("status", event.target.value)} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm">
              <option value="">Svi statusi</option>
              <option value="present">Prisutan</option>
              <option value="absent">Odsutan</option>
              <option value="excused">Opravdano</option>
              <option value="unrecorded">Nije evidentirano</option>
            </select>
          </label>
        </div>
      </section>

      {notice && <p className={`mb-4 rounded-xl px-4 py-3 text-sm ${notice.kind === "success" ? "bg-emerald-50 text-emerald-800" : "bg-rose-50 text-rose-800"}`} role={notice.kind === "success" ? "status" : "alert"}>{notice.text}</p>}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm" aria-label="Zapisi prisustva">
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <h2 className="font-semibold">Zapisi prisustva</h2>
          {state.status === "ready" && <span className="text-sm text-slate-500">{rows.length} {rows.length === 1 ? "zapis" : "zapisa"}</span>}
        </div>
        {state.status === "loading" && <p className="p-8 text-center text-slate-600" role="status">Učitavanje evidencije…</p>}
        {state.status === "error" && (
          <div className="p-8 text-center" role="alert">
            <p className="font-medium text-rose-700">{state.message}</p>
            <button type="button" onClick={() => setRefresh((current) => current + 1)} className="mt-3 text-sm font-semibold underline">Pokušajte ponovo</button>
          </div>
        )}
        {state.status === "ready" && rows.length === 0 && <p className="p-8 text-center text-slate-600" role="status">Nema zapisa koji odgovaraju izabranim filterima.</p>}
        {state.status === "ready" && rows.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[850px] border-collapse text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th scope="col" className="px-4 py-3 font-semibold">Zaposleni</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Odeljenje</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Aktivnost</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Datum i vreme</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Prisustvo</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((row) => (
                  <tr key={row.scheduleEntryId} className="align-middle hover:bg-slate-50/70">
                    <th scope="row" className="px-4 py-4 font-semibold text-slate-900">{row.fullName}</th>
                    <td className="px-4 py-4 text-slate-600">{row.department}</td>
                    <td className="px-4 py-4 font-medium">{row.activity}</td>
                    <td className="whitespace-nowrap px-4 py-4 text-slate-600">
                      <span className="block">{dateTimeFormatter.format(new Date(row.startsAt))}</span>
                      <span className="mt-1 block text-xs text-slate-500">do {dateTimeFormatter.format(new Date(row.endsAt))}</span>
                    </td>
                    <td className="px-4 py-4">
                      <div className="flex flex-wrap items-center gap-2">
                        <StatusBadge status={labelFor(row.status)} />
                        <label className="sr-only" htmlFor={`status-${row.scheduleEntryId}`}>Izmeni status za {row.fullName}, {row.activity}</label>
                        <select id={`status-${row.scheduleEntryId}`} value={labelFor(row.status)} disabled={savingId === row.scheduleEntryId} onChange={(event) => void updateStatus(row, event.target.value as AttendanceStatus)} className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs disabled:opacity-50">
                          <option value="unrecorded">Nije evidentirano</option>
                          <option value="present">Prisutan</option>
                          <option value="absent">Odsutan</option>
                          <option value="excused">Opravdano</option>
                        </select>
                        {savingId === row.scheduleEntryId && <span className="text-xs text-slate-500" role="status">Čuvanje…</span>}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <p className="mt-4 text-xs text-slate-500">Vremena su prikazana u vremenskoj zoni Europe/Belgrade.</p>
    </main>
  );
}
