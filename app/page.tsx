"use client";

import { useState } from "react";

const employees = ["Ana Petrović", "Marko Jovanović", "Jelena Ilić"];

export default function Home() {
  const [present, setPresent] = useState<string[]>([]);

  return (
    <main className="mx-auto max-w-3xl px-5 py-16">
      <h1 className="text-3xl font-bold tracking-tight">Evidencija prisustva</h1>
      <p className="mt-2 text-slate-600">
        Probni podaci se vraćaju na početno stanje kada osvežite stranicu.
      </p>
      <section className="mt-8 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex justify-between bg-slate-900 px-5 py-4 text-white">
          <h2 className="font-semibold">Zaposleni</h2>
          <p aria-live="polite">Prisutno {present.length} od {employees.length}</p>
        </div>
        {employees.map((name) => (
          <label key={name} className="flex cursor-pointer items-center justify-between gap-3 border-t border-slate-100 p-5 hover:bg-slate-50">
            {name}
            <span className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                className="size-5 accent-emerald-700"
                checked={present.includes(name)}
                onChange={(event) => {
                  const checked = event.target.checked;
                  setPresent((current) =>
                    checked ? [...current, name] : current.filter((item) => item !== name)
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
