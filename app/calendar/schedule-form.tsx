"use client";

import { useState, type FormEvent } from "react";

export type ScheduleFormValues = {
  userId: string;
  activityId: string;
  date: string;
  startTime: string;
  endTime: string;
};

export type ScheduleEmployeeOption = { id: string; fullName: string; department: string };
export type ScheduleActivityOption = { id: string; name: string };

type ScheduleFormProps = {
  mode: "create" | "edit";
  initialValues: ScheduleFormValues;
  employees: ScheduleEmployeeOption[];
  activities: ScheduleActivityOption[];
  saving: boolean;
  onCancel: () => void;
  onSubmit: (values: ScheduleFormValues) => Promise<string | null>;
};

export function ScheduleForm({
  mode,
  initialValues,
  employees,
  activities,
  saving,
  onCancel,
  onSubmit,
}: ScheduleFormProps) {
  const [values, setValues] = useState(initialValues);
  const [error, setError] = useState("");

  function updateField(field: keyof ScheduleFormValues, value: string) {
    setValues((current) => ({ ...current, [field]: value }));
    setError("");
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (values.endTime <= values.startTime) {
      setError("Vreme završetka mora biti nakon vremena početka.");
      return;
    }

    const submitError = await onSubmit(values);
    if (submitError) setError(submitError);
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-slate-950/40 p-0 sm:items-center sm:p-5"
      onMouseDown={(event) => { if (event.target === event.currentTarget && !saving) onCancel(); }}>
      <section role="dialog" aria-modal="true" aria-labelledby="schedule-form-title"
        className="max-h-[92vh] w-full overflow-y-auto rounded-t-2xl bg-white p-5 shadow-2xl sm:max-w-xl sm:rounded-2xl sm:p-7">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-sm font-medium text-indigo-700">Nedeljni kalendar</p>
            <h2 id="schedule-form-title" className="mt-1 text-2xl font-bold">
              {mode === "create" ? "Dodaj termin" : "Uredi termin"}
            </h2>
          </div>
          <button type="button" onClick={onCancel} disabled={saving} aria-label="Zatvori formu"
            className="rounded-lg px-3 py-1 text-xl text-slate-500 hover:bg-slate-100 disabled:opacity-50">×</button>
        </div>

        <form className="mt-6 space-y-4" onSubmit={handleSubmit}>
          <label className="block text-sm font-medium" htmlFor="schedule-employee">
            Zaposleni
            <select id="schedule-employee" value={values.userId} required disabled={saving}
              onChange={(event) => updateField("userId", event.target.value)}
              className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 font-normal focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-100">
              <option value="" disabled>Izaberite zaposlenog</option>
              {employees.map((employee) => (
                <option key={employee.id} value={employee.id}>{employee.fullName} · {employee.department}</option>
              ))}
            </select>
          </label>

          <label className="block text-sm font-medium" htmlFor="schedule-activity">
            Aktivnost
            <select id="schedule-activity" value={values.activityId} required disabled={saving}
              onChange={(event) => updateField("activityId", event.target.value)}
              className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 font-normal focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-100">
              <option value="" disabled>Izaberite aktivnost</option>
              {activities.map((activity) => <option key={activity.id} value={activity.id}>{activity.name}</option>)}
            </select>
          </label>

          <label className="block text-sm font-medium" htmlFor="schedule-date">
            Datum
            <input id="schedule-date" type="date" value={values.date} required disabled={saving}
              onChange={(event) => updateField("date", event.target.value)}
              className="mt-1.5 block w-full rounded-lg border border-slate-300 px-3 py-2.5 font-normal focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-100" />
          </label>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="block text-sm font-medium" htmlFor="schedule-start-time">
              Vreme početka
              <input id="schedule-start-time" type="time" value={values.startTime} required disabled={saving}
                onChange={(event) => updateField("startTime", event.target.value)}
                className="mt-1.5 block w-full rounded-lg border border-slate-300 px-3 py-2.5 font-normal focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-100" />
            </label>
            <label className="block text-sm font-medium" htmlFor="schedule-end-time">
              Vreme završetka
              <input id="schedule-end-time" type="time" value={values.endTime} required disabled={saving}
                onChange={(event) => updateField("endTime", event.target.value)}
                className="mt-1.5 block w-full rounded-lg border border-slate-300 px-3 py-2.5 font-normal focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-100" />
            </label>
          </div>

          {employees.length === 0 && <p className="text-sm text-amber-800" role="status">Nema zaposlenih koje možete da rasporedite.</p>}
          {activities.length === 0 && <p className="text-sm text-amber-800" role="status">U bazi nema dostupnih aktivnosti.</p>}
          {error && <p className="text-sm text-red-700" role="alert">{error}</p>}

          <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
            <button type="button" onClick={onCancel} disabled={saving}
              className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold hover:bg-slate-50 disabled:opacity-50">Otkaži</button>
            <button type="submit" disabled={saving || employees.length === 0 || activities.length === 0}
              className="rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-700 disabled:cursor-wait disabled:opacity-60">
              {saving ? "Čuvanje…" : mode === "create" ? "Dodaj termin" : "Sačuvaj izmene"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
