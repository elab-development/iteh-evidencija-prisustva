"use client";

import { useEffect, useState } from "react";

type Employee = { id: string; fullName: string; department: string };
type EmployeeList =
  | { status: "loading" }
  | { status: "error" }
  | { status: "ready"; employees: Employee[] };

export default function Home() {
  const [list, setList] = useState<EmployeeList>({ status: "loading" });
  const [present, setPresent] = useState<string[]>([]);

  useEffect(() => {
    const controller = new AbortController();

    async function loadEmployees() {
      try {
        const response = await fetch("/api/employees", { signal: controller.signal });
        if (!response.ok) {
          throw new Error("Nije moguće učitati zaposlene.");
        }

        const employees: Employee[] = await response.json();
        if (!controller.signal.aborted) {
          setList({ status: "ready", employees });
        }
      } catch {
        if (!controller.signal.aborted) {
          setList({ status: "error" });
        }
      }
    }

    void loadEmployees();
    return () => controller.abort();
  }, []);

  return (
    <main className="mx-auto max-w-3xl px-5 py-16">
      <h1 className="text-3xl font-bold tracking-tight">Evidencija prisustva</h1>
      <p className="mt-2 text-slate-600">
        Oznake prisustva se resetuju kada osvežite stranicu.
      </p>
      <p className="mt-3 text-sm">
        Potrebno vam je korisničko ime? <a href="/register" className="font-medium text-slate-900 underline">Registrujte se</a>
      </p>
      <section className="mt-8 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex justify-between bg-slate-900 px-5 py-4 text-white">
          <h2 className="font-semibold">Zaposleni</h2>
          {list.status === "ready" && (
            <p aria-live="polite">Prisutno {present.length} od {list.employees.length}</p>
          )}
        </div>
        {list.status === "loading" && <p className="p-5" role="status">Učitavanje zaposlenih…</p>}
        {list.status === "error" && (
          <p className="p-5 text-red-700" role="alert">
            Zaposleni nisu mogli da se učitaju. Pokušajte da osvežite stranicu.
          </p>
        )}
        {list.status === "ready" && list.employees.length === 0 && (
          <p className="p-5" role="status">Nema zaposlenih za prikaz.</p>
        )}
        {list.status === "ready" && list.employees.map(({ id, fullName, department }) => (
          <label key={id} className="flex cursor-pointer items-center justify-between gap-3 border-t border-slate-100 p-5 hover:bg-slate-50">
            <span>
              {fullName}
              <span className="block text-sm text-slate-600">{department}</span>
            </span>
            <span className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                className="size-5 accent-emerald-700"
                checked={present.includes(id)}
                onChange={(event) => {
                  const checked = event.target.checked;
                  setPresent((current) =>
                    checked ? [...current, id] : current.filter((item) => item !== id)
                  );
                }}
              />
              Prisustvo
            </span>
          </label>
        ))}
      </section>
    </main>
  );
}
