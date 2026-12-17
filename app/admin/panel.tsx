"use client";

import { useEffect, useState, type FormEvent } from "react";

type CatalogItem = { id: string; name: string; description?: string | null };
type Employee = { id: string; fullName: string; email: string; departmentId: string };
type Overview = {
  employees: Employee[];
  departments: CatalogItem[];
  activities: CatalogItem[];
  stats: { employees: number; departments: number; activities: number; scheduled: number };
};
type Mutation = (path: string, method: "POST" | "PATCH", body: object) => Promise<boolean>;

const input = "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm";
const button = "rounded-lg bg-slate-900 px-3 py-2 text-sm font-semibold text-white hover:bg-slate-700 disabled:opacity-60";
const link = "text-sm font-medium text-indigo-700 underline underline-offset-4";
const card = "rounded-2xl border border-slate-200 bg-white p-5 shadow-sm";

async function adminFetch(url: string, options?: RequestInit) {
  const response = await fetch(url, { cache: "no-store", ...options });
  if (!response.ok) {
    const body: unknown = await response.json().catch(() => null);
    throw new Error(body && typeof body === "object" && "error" in body && typeof body.error === "string"
      ? body.error : "Zahtev nije uspeo. Pokušajte ponovo.");
  }
  return response;
}

export function AdminPanel() {
  const [overview, setOverview] = useState<Overview | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [loadingError, setLoadingError] = useState("");
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ kind: "error" | "success"; text: string } | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    adminFetch("/api/admin", { signal: controller.signal })
      .then(async (response) => {
        const data: Overview = await response.json();
        if (!controller.signal.aborted) setOverview(data);
      })
      .catch((error: Error) => {
        if (!controller.signal.aborted) setLoadingError(error.message);
      });
    return () => controller.abort();
  }, [attempt]);

  const mutate: Mutation = async (path, method, body) => {
    setSaving(true);
    setNotice(null);
    try {
      await adminFetch(`/api/admin/${path}`, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      try {
        const response = await adminFetch("/api/admin");
        setOverview(await response.json());
        setNotice({ kind: "success", text: "Izmena je sačuvana." });
      } catch {
        setNotice({ kind: "error", text: "Izmena je sačuvana, ali pregled nije osvežen. Osvežite stranicu." });
      }
      return true;
    } catch (error) {
      setNotice({ kind: "error", text: error instanceof Error ? error.message : "Izmena nije sačuvana." });
      return false;
    } finally {
      setSaving(false);
    }
  };

  return (
    <main className="mx-auto max-w-6xl space-y-5 px-5 pb-16 pt-8">
      <h1 className="text-3xl font-bold tracking-tight">Administratorski panel</h1>
      {loadingError && (
        <div className={card}>
          <p className="text-red-700" role="alert">{loadingError}</p>
          <button className={link} type="button" onClick={() => {
            setLoadingError("");
            setAttempt((value) => value + 1);
          }}>Pokušaj ponovo</button>
        </div>
      )}
      {!overview && !loadingError && <p role="status">Učitavanje administratorskih podataka…</p>}
      {overview && (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {[
              ["Zaposleni", overview.stats.employees],
              ["Odeljenja", overview.stats.departments],
              ["Aktivnosti", overview.stats.activities],
              ["Zakazani termini", overview.stats.scheduled],
            ].map(([label, value]) => (
              <dl key={label} className={card}>
                <dt className="text-sm font-medium text-slate-600">{label}</dt>
                <dd className="mt-1 text-3xl font-bold tabular-nums">{value}</dd>
              </dl>
            ))}
          </div>
          <nav className="flex flex-wrap gap-4" aria-label="Sekcije administratorskog panela">
            <a href="#zaposleni" className={link}>Zaposleni</a>
            <a href="#odeljenja" className={link}>Odeljenja</a>
            <a href="#aktivnosti" className={link}>Aktivnosti</a>
          </nav>
          <div className="sticky top-0 z-10 min-h-8 bg-slate-50 py-1 text-sm">
            {saving && <p role="status">Čuvanje izmene…</p>}
            {notice?.kind === "success" && <p className="text-emerald-800" role="status">{notice.text}</p>}
            {notice?.kind === "error" && <p className="text-red-700" role="alert">{notice.text}</p>}
          </div>
          <section id="zaposleni" className={`${card} scroll-mt-12`}>
            <h2 className="text-xl font-semibold">Zaposleni</h2>
            {overview.employees.length === 0 && <p className="mt-3 text-sm">Nema zaposlenih.</p>}
            <ul className="mt-2 divide-y divide-slate-200">
              {overview.employees.map((employee) => (
                <li key={employee.id} className="grid gap-3 py-3 sm:grid-cols-2 sm:items-center">
                  <div className="min-w-0">
                    <p className="font-medium">{employee.fullName}</p>
                    <p className="break-words text-sm text-slate-600">{employee.email}</p>
                  </div>
                  <form className="flex items-end gap-2" onSubmit={(event) => {
                    event.preventDefault();
                    const departmentId = new FormData(event.currentTarget).get("departmentId");
                    if (departmentId !== employee.departmentId) {
                      void mutate(`employees/${employee.id}`, "PATCH", { departmentId });
                    }
                  }}>
                    <label className="min-w-0 flex-1 text-sm">
                      Odeljenje
                      <select key={employee.departmentId} aria-label={`Odeljenje za ${employee.fullName}`}
                        name="departmentId" className={input} defaultValue={employee.departmentId} disabled={saving}>
                        {overview.departments.map((department) =>
                          <option key={department.id} value={department.id}>{department.name}</option>,
                        )}
                      </select>
                    </label>
                    <button className={button} disabled={saving}>Sačuvaj</button>
                  </form>
                </li>
              ))}
            </ul>
          </section>
          <div className="grid items-start gap-5 md:grid-cols-2">
            <CatalogEditor section="departments" items={overview.departments} saving={saving} mutate={mutate} />
            <CatalogEditor section="activities" items={overview.activities} saving={saving} mutate={mutate} />
          </div>
        </>
      )}
    </main>
  );
}

function CatalogEditor({ section, items, saving, mutate }: {
  section: "departments" | "activities";
  items: CatalogItem[];
  saving: boolean;
  mutate: Mutation;
}) {
  const [editing, setEditing] = useState<CatalogItem | null>(null);
  const isActivity = section === "activities";
  const title = isActivity ? "Aktivnosti" : "Odeljenja";
  const singular = isActivity ? "aktivnosti" : "odeljenja";

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const body = { name: data.get("name"), ...(isActivity ? { description: data.get("description") } : {}) };
    if (await mutate(editing ? `${section}/${editing.id}` : section, editing ? "PATCH" : "POST", body)) {
      form.reset();
      setEditing(null);
    }
  }

  return (
    <section id={isActivity ? "aktivnosti" : "odeljenja"} className={`${card} scroll-mt-12`}>
      <h2 className="text-xl font-semibold">{title}</h2>
      <form key={editing?.id ?? "new"} onSubmit={save} className="mt-3 space-y-2 rounded-lg bg-slate-50 p-3">
        <p className="text-sm font-semibold">{editing ? `Uređivanje ${singular}` : `Dodavanje ${singular}`}</p>
        <label className="block text-sm">
          Naziv {singular}
          <input className={input} name="name" maxLength={100} defaultValue={editing?.name} required disabled={saving} />
        </label>
        {isActivity && (
          <label className="block text-sm">
            Opis aktivnosti
            <textarea className={input} name="description" maxLength={1000} rows={2}
              defaultValue={editing?.description ?? ""} disabled={saving} />
          </label>
        )}
        <div className="flex gap-3">
          <button className={button} disabled={saving}>{editing ? "Sačuvaj izmene" : "Dodaj"}</button>
          {editing && <button className={link} type="button" disabled={saving} onClick={() => setEditing(null)}>Otkaži</button>}
        </div>
      </form>
      {items.length === 0 && <p className="mt-3 text-sm">Nema {singular}.</p>}
      <ul className="mt-2 divide-y divide-slate-200">
        {items.map((item) => (
          <li className="flex items-start justify-between gap-3 py-3" key={item.id}>
            <div className="min-w-0 break-words text-sm">
              <p className="font-medium">{item.name}</p>
              {item.description && <p className="text-slate-600">{item.description}</p>}
            </div>
            <button className={link} type="button" aria-label={`Uredi ${item.name}`}
              disabled={saving} onClick={() => setEditing(item)}>Uredi</button>
          </li>
        ))}
      </ul>
    </section>
  );
}
