"use client";

import { useEffect, useState } from "react";
import { AttendancePanel } from "./attendance-panel";

type Employee = { id: string; fullName: string; department: string };
type EmployeeList =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; employees: Employee[] };

export default function Home() {
  const [list, setList] = useState<EmployeeList>({ status: "loading" });

  useEffect(() => {
    const controller = new AbortController();

    async function loadEmployees() {
      try {
        const response = await fetch("/api/employees", { signal: controller.signal });
        if (!response.ok) {
          if (response.status === 401) throw new Error("Za prikaz zaposlenih prijavite se.");
          const body: unknown = await response.json().catch(() => null);
          throw new Error(body && typeof body === "object" && "error" in body && typeof body.error === "string"
            ? body.error
            : "Nije moguće učitati zaposlene.");
        }

        const employees: Employee[] = await response.json();
        if (!controller.signal.aborted) {
          setList({ status: "ready", employees });
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          setList({ status: "error", message: error instanceof Error ? error.message : "Zaposleni nisu mogli da se učitaju." });
        }
      }
    }

    void loadEmployees();
    return () => controller.abort();
  }, []);

  return (
    <main className="mx-auto max-w-3xl px-5 py-16">
      <h1 className="text-3xl font-bold tracking-tight">Evidencija prisustva</h1>
      <p className="mt-3 text-sm">
        Potrebno vam je korisničko ime? <a href="/register" className="font-medium text-slate-900 underline">Registrujte se</a>
      </p>
      <p className="mt-2 text-sm">
        <a href="/calendar" className="font-medium text-indigo-700 underline underline-offset-4">Otvori nedeljni kalendar aktivnosti</a>
      </p>
      <AttendancePanel />
      <section className="mt-8 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex justify-between bg-slate-900 px-5 py-4 text-white">
          <h2 className="font-semibold">Zaposleni</h2>
        </div>
        {list.status === "loading" && <p className="p-5" role="status">Učitavanje zaposlenih…</p>}
        {list.status === "error" && (
          <p className="p-5 text-red-700" role="alert">
            {list.message}{list.message.includes("prijavite se") && <> <a className="font-medium underline" href="/login">Prijava</a></>}
          </p>
        )}
        {list.status === "ready" && list.employees.length === 0 && (
          <p className="p-5" role="status">Nema zaposlenih za prikaz.</p>
        )}
        {list.status === "ready" && list.employees.map(({ id, fullName, department }) => (
          <div key={id} className="border-t border-slate-100 p-5">
            <span>
              {fullName}
              <span className="block text-sm text-slate-600">{department}</span>
            </span>
          </div>
        ))}
      </section>
    </main>
  );
}
