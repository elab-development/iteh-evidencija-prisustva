"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { belgradeDateTimeInputValues } from "../../lib/schedule-time";
import {
  ScheduleForm,
  type ScheduleActivityOption,
  type ScheduleEmployeeOption,
  type ScheduleFormValues,
} from "./schedule-form";

type ScheduleEntry = {
  id: string;
  employeeId: string;
  activityId: string;
  startsAt: string;
  endsAt: string;
  employee: string;
  department: string;
  activity: string;
};

type ActivityBlock = {
  key: string;
  activityId: string;
  activity: string;
  startsAt: Date;
  endsAt: Date;
  employees: { entryId: string; userId: string; name: string; department: string }[];
  entries: ScheduleEntry[];
};

type ActivityLane = { activity: ActivityBlock; lane: number; laneCount: number };

type CalendarState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; entries: ScheduleEntry[] };

type OptionsState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | {
      status: "ready";
      canManage: boolean;
      employees: ScheduleEmployeeOption[];
      activities: ScheduleActivityOption[];
    };

type ScheduleFormState = {
  mode: "create" | "edit";
  id?: string;
  values: ScheduleFormValues;
};

const HOUR_HEIGHT = 56;
const DAY_START = 0;
const DAY_END = 24;
const CALENDAR_TIME_ZONE = "Europe/Belgrade";
const calendarDateFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: CALENDAR_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
const timeFormatter = new Intl.DateTimeFormat("sr-Latn-RS", {
  timeZone: CALENDAR_TIME_ZONE,
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
const dayFormatter = new Intl.DateTimeFormat("sr-Latn-RS", {
  timeZone: CALENDAR_TIME_ZONE,
  weekday: "long",
  day: "numeric",
  month: "short",
});
const weekFormatter = new Intl.DateTimeFormat("sr-Latn-RS", {
  timeZone: CALENDAR_TIME_ZONE,
  day: "numeric",
  month: "long",
  year: "numeric",
});

function calendarDateParts(date: Date) {
  const parts = calendarDateFormatter.formatToParts(date);
  return {
    year: Number(parts.find(({ type }) => type === "year")?.value),
    month: Number(parts.find(({ type }) => type === "month")?.value),
    day: Number(parts.find(({ type }) => type === "day")?.value),
  };
}

function startOfWeek(date: Date) {
  const { year, month, day } = calendarDateParts(date);
  const monday = new Date(Date.UTC(year, month - 1, day));
  const weekday = (monday.getUTCDay() + 6) % 7;
  monday.setUTCDate(monday.getUTCDate() - weekday);
  return monday;
}

function addDays(date: Date, days: number) {
  const result = new Date(date);
  result.setUTCDate(result.getUTCDate() + days);
  return result;
}

function apiDate(date: Date) {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-${String(date.getUTCDate()).padStart(2, "0")}`;
}

function sameLocalDate(left: Date, right: Date) {
  const leftDate = calendarDateParts(left);
  const rightDate = calendarDateParts(right);
  return leftDate.year === rightDate.year && leftDate.month === rightDate.month && leftDate.day === rightDate.day;
}

function groupActivities(entries: ScheduleEntry[]): ActivityBlock[] {
  const groups = new Map<string, ActivityBlock>();
  for (const entry of entries) {
    const key = `${entry.activityId}|${entry.startsAt}|${entry.endsAt}`;
    const group = groups.get(key);
    if (group) {
      group.employees.push({
        entryId: entry.id,
        userId: entry.employeeId,
        name: entry.employee,
        department: entry.department,
      });
      group.entries.push(entry);
    } else {
      groups.set(key, {
        key,
        activityId: entry.activityId,
        activity: entry.activity,
        startsAt: new Date(entry.startsAt),
        endsAt: new Date(entry.endsAt),
        employees: [{
          entryId: entry.id,
          userId: entry.employeeId,
          name: entry.employee,
          department: entry.department,
        }],
        entries: [entry],
      });
    }
  }
  return [...groups.values()].sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
}

async function responseError(response: Response) {
  const body: unknown = await response.json().catch(() => null);
  return body && typeof body === "object" && "error" in body && typeof body.error === "string"
    ? body.error
    : "Zahtev nije uspeo. Pokušajte ponovo.";
}

function getPosition(activity: ActivityBlock) {
  const startParts = timeFormatter.formatToParts(activity.startsAt);
  const endParts = timeFormatter.formatToParts(activity.endsAt);
  const startMinutes = Number(startParts.find(({ type }) => type === "hour")?.value) * 60 +
    Number(startParts.find(({ type }) => type === "minute")?.value);
  const endMinutes = Number(endParts.find(({ type }) => type === "hour")?.value) * 60 +
    Number(endParts.find(({ type }) => type === "minute")?.value);
  const offset = Math.max(0, startMinutes - DAY_START * 60);
  const duration = Math.max(30, (endMinutes > startMinutes ? endMinutes : 24 * 60) - startMinutes);
  return {
    top: (offset / 60) * HOUR_HEIGHT,
    height: Math.max(42, (duration / 60) * HOUR_HEIGHT),
  };
}

function layoutOverlappingActivities(activities: ActivityBlock[]): ActivityLane[] {
  const sorted = [...activities].sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
  const result: ActivityLane[] = [];
  let cluster: { activity: ActivityBlock; lane: number; end: number }[] = [];
  let clusterEnd = -Infinity;

  function finishCluster() {
    const laneCount = cluster.reduce((maximum, item) => Math.max(maximum, item.lane + 1), 1);
    result.push(...cluster.map(({ activity, lane }) => ({ activity, lane, laneCount })));
    cluster = [];
    clusterEnd = -Infinity;
  }

  for (const activity of sorted) {
    const start = activity.startsAt.getTime();
    const end = activity.endsAt.getTime();
    if (cluster.length > 0 && start >= clusterEnd) finishCluster();
    let lane = cluster.findIndex((item) => item.end <= start);
    if (lane < 0) lane = cluster.reduce((maximum, item) => Math.max(maximum, item.lane + 1), 0);
    cluster.push({ activity, lane, end });
    clusterEnd = Math.max(clusterEnd, end);
  }
  if (cluster.length > 0) finishCluster();
  return result;
}

export function Calendar() {
  const [week, setWeek] = useState<Date | null>(null);
  const [state, setState] = useState<CalendarState>({ status: "loading" });
  const [options, setOptions] = useState<OptionsState>({ status: "loading" });
  const [selected, setSelected] = useState<ActivityBlock | null>(null);
  const [form, setForm] = useState<ScheduleFormState | null>(null);
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState("");
  const [notice, setNotice] = useState<{ kind: "success" | "error"; message: string } | null>(null);
  const [refreshCount, setRefreshCount] = useState(0);

  useEffect(() => setWeek(startOfWeek(new Date())), []);

  const loadWeek = useCallback(async (signal: AbortSignal) => {
    if (!week) return;
    setState({ status: "loading" });
    try {
      // API date boundaries are UTC; include one-day padding then select the local week here.
      const from = apiDate(addDays(week, -1));
      const to = apiDate(addDays(week, 7));
      const response = await fetch(`/api/schedule?from=${from}&to=${to}`, {
        signal,
        cache: "no-store",
      });
      if (!response.ok) throw new Error(await responseError(response));
      const entries: unknown = await response.json();
      if (!Array.isArray(entries)) throw new Error("Neispravan odgovor rasporeda.");
      if (!signal.aborted) setState({ status: "ready", entries: entries as ScheduleEntry[] });
    } catch (error) {
      if (!signal.aborted) {
        setState({ status: "error", message: error instanceof Error ? error.message : "Raspored nije mogao da se učita." });
      }
    }
  }, [week, refreshCount]);

  useEffect(() => {
    if (!week) return;
    const controller = new AbortController();
    void loadWeek(controller.signal);
    return () => controller.abort();
  }, [loadWeek, week]);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/schedule/options", { signal: controller.signal, cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error(await responseError(response));
        const data: unknown = await response.json();
        if (!data || typeof data !== "object" || !("canManage" in data) ||
            !("employees" in data) || !("activities" in data) ||
            typeof data.canManage !== "boolean" || !Array.isArray(data.employees) || !Array.isArray(data.activities)) {
          throw new Error("Podaci za formu termina nisu ispravni.");
        }
        if (!controller.signal.aborted) {
          setOptions({
            status: "ready",
            canManage: data.canManage,
            employees: data.employees as ScheduleEmployeeOption[],
            activities: data.activities as ScheduleActivityOption[],
          });
        }
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setOptions({ status: "error", message: error instanceof Error ? error.message : "Izbori za kalendar nisu mogli da se učitaju." });
        }
      });
    return () => controller.abort();
  }, []);

  const days = useMemo(() => week ? Array.from({ length: 7 }, (_, index) => addDays(week, index)) : [], [week]);
  const weekLabel = week
    ? `${weekFormatter.format(week)} – ${weekFormatter.format(addDays(week, 6))}`
    : "Učitavanje nedelje…";
  const activities = state.status === "ready" ? groupActivities(state.entries) : [];
  const canManage = options.status === "ready" && options.canManage;

  function openCreateForm() {
    if (options.status !== "ready" || !options.canManage) return;
    setNotice(null);
    setForm({
      mode: "create",
      values: {
        userId: options.employees[0]?.id ?? "",
        activityId: options.activities[0]?.id ?? "",
        date: week ? belgradeDateTimeInputValues(week).date : belgradeDateTimeInputValues(new Date()).date,
        startTime: "09:00",
        endTime: "10:00",
      },
    });
  }

  function openEditForm(entry: ScheduleEntry) {
    const start = belgradeDateTimeInputValues(new Date(entry.startsAt));
    const end = belgradeDateTimeInputValues(new Date(entry.endsAt));
    setNotice(null);
    setForm({
      mode: "edit",
      id: entry.id,
      values: {
        userId: entry.employeeId,
        activityId: entry.activityId,
        date: start.date,
        startTime: start.time,
        endTime: end.time,
      },
    });
  }

  async function saveEntry(values: ScheduleFormValues) {
    if (!form) return "Forma nije spremna. Osvežite stranicu i pokušajte ponovo.";
    setSaving(true);
    try {
      const response = await fetch("/api/schedule", {
        method: form.mode === "create" ? "POST" : "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form.mode === "create" ? values : { ...values, id: form.id }),
      });
      if (!response.ok) return await responseError(response);

      setForm(null);
      setSelected(null);
      setNotice({ kind: "success", message: form.mode === "create" ? "Termin je uspešno dodat." : "Termin je uspešno izmenjen." });
      setRefreshCount((count) => count + 1);
      return null;
    } catch {
      return "Nije moguće povezati se sa serverom. Pokušajte ponovo.";
    } finally {
      setSaving(false);
    }
  }

  async function deleteEntry(entry: ScheduleEntry) {
    if (!window.confirm(`Da li sigurno želite da obrišete termin „${entry.activity}“ za zaposlenog ${entry.employee}?`)) return;
    setDeletingId(entry.id);
    setDeleteError("");
    setNotice(null);
    try {
      const response = await fetch("/api/schedule", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: entry.id }),
      });
      if (!response.ok) throw new Error(await responseError(response));
      setSelected(null);
      setNotice({ kind: "success", message: "Termin je uspešno obrisan." });
      setRefreshCount((count) => count + 1);
    } catch (error) {
      setDeleteError(error instanceof Error ? error.message : "Termin nije mogao da se obriše.");
    } finally {
      setDeletingId(null);
    }
  }

  async function exportCalendar() {
    setExporting(true);
    setNotice(null);
    try {
      const response = await fetch("/api/schedule/export", {
        cache: "no-store",
        credentials: "same-origin",
      });
      if (!response.ok) throw new Error(await responseError(response));
      if (!(response.headers.get("Content-Type") ?? "").toLowerCase().startsWith("text/calendar")) {
        throw new Error("Server nije vratio ispravan ICS kalendar.");
      }

      const calendarFile = await response.blob();
      const fileUrl = URL.createObjectURL(calendarFile);
      const downloadLink = document.createElement("a");
      downloadLink.href = fileUrl;
      downloadLink.download = "evidencija-prisustva.ics";
      document.body.append(downloadLink);
      downloadLink.click();
      downloadLink.remove();
      window.setTimeout(() => URL.revokeObjectURL(fileUrl), 1000);
      setNotice({ kind: "success", message: "ICS kalendar je preuzet." });
    } catch (error) {
      setNotice({
        kind: "error",
        message: error instanceof Error ? error.message : "Izvoz kalendara nije uspeo. Pokušajte ponovo.",
      });
    } finally {
      setExporting(false);
    }
  }

  return (
    <main className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6 lg:px-8">
      <header className="mb-7 flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <a href="/" className="text-sm font-medium text-slate-600 hover:text-slate-950">← Evidencija prisustva</a>
          <h1 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">Nedeljni kalendar</h1>
          <p className="mt-2 text-slate-600">Pregled aktivnosti zaposlenih po danima i vremenu.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {options.status === "ready" && (
            <button type="button" onClick={() => void exportCalendar()} disabled={exporting}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 shadow-sm hover:bg-slate-50 disabled:cursor-wait disabled:opacity-60">
              {exporting ? "Izvoz u toku…" : "Izvezi kalendar"}
            </button>
          )}
          <nav aria-label="Navigacija kroz nedelje" className="flex items-center gap-2">
            <button type="button" onClick={() => week && setWeek(addDays(week, -7))} disabled={!week} aria-label="Prethodna nedelja" className="calendar-nav-button">←</button>
            <button type="button" onClick={() => week && setWeek(startOfWeek(new Date()))} disabled={!week} className="calendar-nav-button px-4">Danas</button>
            <button type="button" onClick={() => week && setWeek(addDays(week, 7))} disabled={!week} aria-label="Sledeća nedelja" className="calendar-nav-button">→</button>
          </nav>
          {canManage && (
            <button type="button" onClick={openCreateForm}
              className="rounded-lg bg-indigo-700 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-700">
              Dodaj termin
            </button>
          )}
        </div>
      </header>

      {options.status === "error" && <p className="mb-4 rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-800" role="alert">{options.message}</p>}
      {notice && <p className={`mb-4 rounded-xl px-4 py-3 text-sm ${notice.kind === "success" ? "bg-emerald-50 text-emerald-800" : "bg-rose-50 text-rose-800"}`} role={notice.kind === "success" ? "status" : "alert"}>{notice.message}</p>}

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm" aria-label={`Kalendar za nedelju ${weekLabel}`}>
        <div className="border-b border-slate-200 px-5 py-4">
          <h2 className="font-semibold capitalize">{weekLabel}</h2>
        </div>
        {state.status === "loading" && <p className="p-8 text-center text-slate-600" role="status">Učitavanje aktivnosti…</p>}
        {state.status === "error" && (
          <div className="p-8 text-center" role="alert">
            <p className="font-medium text-red-700">{state.message}</p>
            <button type="button" onClick={() => week && setWeek(new Date(week))} className="mt-3 text-sm font-semibold text-slate-800 underline">Pokušajte ponovo</button>
          </div>
        )}
        {state.status === "ready" && activities.length === 0 && (
          <p className="border-b border-slate-200 bg-slate-50 px-5 py-3 text-center text-sm text-slate-600" role="status">Nema aktivnosti za ovu nedelju.</p>
        )}
        {state.status === "ready" && (
          <div className="overflow-x-auto">
            <div className="min-w-[900px]">
              <div className="grid grid-cols-[64px_repeat(7,minmax(110px,1fr))] border-b border-slate-200 bg-slate-50/80">
                <div aria-hidden="true" />
                {days.map((day) => (
                  <div key={day.toISOString()} className={`border-l border-slate-200 px-2 py-3 text-center ${sameLocalDate(day, new Date()) ? "text-indigo-700" : "text-slate-600"}`}>
                    <div className="text-xs font-medium uppercase">{dayFormatter.format(day).split(" ")[0]}</div>
                    <div className="mt-1 text-sm font-bold capitalize">{dayFormatter.format(day).replace(/^\S+\s/, "")}</div>
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-[64px_repeat(7,minmax(110px,1fr))]">
                <div className="relative" style={{ height: (DAY_END - DAY_START) * HOUR_HEIGHT }} aria-hidden="true">
                  {Array.from({ length: DAY_END - DAY_START }, (_, index) => DAY_START + index).map((hour) => (
                    <div key={hour} className="absolute right-2 -translate-y-1/2 text-xs text-slate-500" style={{ top: (hour - DAY_START) * HOUR_HEIGHT }}>
                      {String(hour).padStart(2, "0")}:00
                    </div>
                  ))}
                </div>
                {days.map((day) => {
                  const dayActivities = layoutOverlappingActivities(
                    activities.filter((activity) => sameLocalDate(activity.startsAt, day)),
                  );
                  return (
                    <div key={day.toISOString()} className="relative border-l border-slate-200" style={{ height: (DAY_END - DAY_START) * HOUR_HEIGHT }}>
                      {Array.from({ length: DAY_END - DAY_START + 1 }, (_, index) => (
                        <div key={index} className="absolute inset-x-0 border-t border-slate-100" style={{ top: index * HOUR_HEIGHT }} />
                      ))}
                      {dayActivities.map(({ activity, lane, laneCount }) => {
                        const { top, height } = getPosition(activity);
                        const colors = ["border-indigo-300 bg-indigo-50 text-indigo-950", "border-teal-300 bg-teal-50 text-teal-950", "border-amber-300 bg-amber-50 text-amber-950"];
                        const color = colors[[...activity.activity].reduce((sum, char) => sum + char.charCodeAt(0), 0) % colors.length];
                        return (
                          <button key={activity.key} type="button" onClick={() => { setSelected(activity); setDeleteError(""); }} style={{ top, height, left: `calc(${(lane * 100) / laneCount}% + 3px)`, width: `calc(${100 / laneCount}% - 6px)` }} className={`absolute z-10 overflow-hidden rounded-lg border-l-4 p-2 text-left shadow-sm transition hover:z-20 hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-indigo-700 ${color}`}>
                            <span className="block truncate text-xs font-bold sm:text-sm">{activity.activity}</span>
                            <span className="mt-1 block text-[11px] font-medium">{timeFormatter.format(activity.startsAt)}–{timeFormatter.format(activity.endsAt)}</span>
                            <span className="mt-1 block truncate text-[11px]">{activity.employees.map(({ name }) => name).join(", ")}</span>
                          </button>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </section>

      {selected && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/40 p-0 sm:items-center sm:p-5" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelected(null); }}>
          <section role="dialog" aria-modal="true" aria-labelledby="activity-title" className="max-h-[85vh] w-full overflow-y-auto rounded-t-2xl bg-white p-6 shadow-2xl sm:max-w-lg sm:rounded-2xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-sm font-medium text-indigo-700">Detalji aktivnosti</p>
                <h2 id="activity-title" className="mt-1 text-2xl font-bold">{selected.activity}</h2>
              </div>
              <button type="button" onClick={() => setSelected(null)} aria-label="Zatvori detalje" className="rounded-lg px-3 py-1 text-xl text-slate-500 hover:bg-slate-100">×</button>
            </div>
            <p className="mt-4 rounded-xl bg-slate-50 p-4 font-medium capitalize">
              {new Intl.DateTimeFormat("sr-Latn-RS", { timeZone: CALENDAR_TIME_ZONE, weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(selected.startsAt)}<br />
              <span className="text-slate-600">{timeFormatter.format(selected.startsAt)} – {timeFormatter.format(selected.endsAt)}</span>
            </p>
            <h3 className="mt-5 font-semibold">Zaposleni ({selected.entries.length})</h3>
            <ul className="mt-2 divide-y divide-slate-100">
              {selected.entries.map((entry) => (
                <li key={entry.id} className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between">
                  <span>{entry.employee}<span className="block text-sm text-slate-500">{entry.department}</span></span>
                  {canManage && (
                    <div className="flex flex-wrap gap-2">
                      <button type="button" onClick={() => openEditForm(entry)}
                        className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold hover:bg-slate-50">Uredi</button>
                      <button type="button" onClick={() => void deleteEntry(entry)} disabled={deletingId === entry.id}
                        className="rounded-lg border border-rose-200 px-3 py-2 text-sm font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-60">
                        {deletingId === entry.id ? "Brisanje…" : "Obriši"}
                      </button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
            {deleteError && <p className="mt-4 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800" role="alert">{deleteError}</p>}
          </section>
        </div>
      )}

      {form && options.status === "ready" && options.canManage && (
        <ScheduleForm
          mode={form.mode}
          initialValues={form.values}
          employees={options.employees}
          activities={options.activities}
          saving={saving}
          onCancel={() => { if (!saving) setForm(null); }}
          onSubmit={saveEntry}
        />
      )}
    </main>
  );
}
