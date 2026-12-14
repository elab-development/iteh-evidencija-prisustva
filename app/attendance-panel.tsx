"use client";

import { useEffect, useState } from "react";

type Term = { id: string; activity: string; startsAt: string; endsAt: string };
type Status = "present" | "absent";
type Row = {
  scheduleEntryId: string;
  fullName: string;
  department: string;
  status: Status | "excused" | null;
};
type Load<T> = { state: "loading" | "error" } | { state: "ready"; data: T };

const formatter = new Intl.DateTimeFormat("sr-Latn-RS", {
  dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Belgrade",
});
const statusLabels = { present: "Prisutan", absent: "Odsutan", excused: "Opravdano odsutan" };

async function fetchJson<T>(url: string, options?: RequestInit): Promise<T> {
  const response = await fetch(url, options);
  if (!response.ok) {
    throw new Error("Zahtev nije uspeo.");
  }

  return response.json();
}

export function AttendancePanel() {
  const [terms, setTerms] = useState<Load<Term[]>>({ state: "loading" });
  const [selected, setSelected] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    fetchJson<Term[]>("/api/schedule", { signal: controller.signal })
      .then((entries) => {
        if (controller.signal.aborted) return;
        const unique = new Map<string, Term>();
        for (const entry of entries) {
          const key = JSON.stringify([entry.activity, entry.startsAt, entry.endsAt]);
          if (!unique.has(key)) unique.set(key, entry);
        }
        const options = [...unique.values()];
        const requested = new URL(window.location.href).searchParams.get("termin");
        setTerms({ state: "ready", data: options });
        setSelected(options.find(({ id }) => id === requested)?.id ?? options[0]?.id ?? "");
      })
      .catch(() => {
        if (!controller.signal.aborted) setTerms({ state: "error" });
      });
    return () => controller.abort();
  }, []);

  return (
    <section className="mt-8 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <h2 className="text-lg font-semibold">Prisustvo po terminu</h2>
      {terms.state === "loading" && <p role="status">Učitavanje termina…</p>}
      {terms.state === "error" && <p role="alert">Termini nisu mogli da se učitaju.</p>}
      {terms.state === "ready" && terms.data.length === 0 && <p>Nema termina u rasporedu.</p>}
      {terms.state === "ready" && terms.data.length > 0 && (
        <label className="mt-3 block">
          Termin aktivnosti
          <select
            className="mt-1 block w-full rounded border border-slate-400 bg-white p-2"
            value={selected}
            onChange={(event) => {
              const id = event.target.value;
              const url = new URL(window.location.href);
              url.searchParams.set("termin", id);
              window.history.replaceState(null, "", url);
              setSelected(id);
            }}
          >
            {terms.data.map(({ id, activity, startsAt, endsAt }) => (
              <option key={id} value={id}>
                {activity} · {formatter.formatRange(new Date(startsAt), new Date(endsAt))}
              </option>
            ))}
          </select>
        </label>
      )}
      {selected && <AttendanceRoster key={selected} termId={selected} />}
      <p className="mt-4 text-sm text-slate-600">
        Lokalna razvojna verzija. Za javnu upotrebu potrebno je zaštititi upis prijavom i proverom dozvola.
      </p>
    </section>
  );
}

function AttendanceRoster({ termId }: { termId: string }) {
  const [rows, setRows] = useState<Load<Row[]>>({ state: "loading" });

  useEffect(() => {
    const controller = new AbortController();
    fetchJson<Row[]>(`/api/attendance?scheduleEntryId=${encodeURIComponent(termId)}`, {
      signal: controller.signal,
    })
      .then((data) => {
        if (!controller.signal.aborted) setRows({ state: "ready", data });
      })
      .catch(() => {
        if (!controller.signal.aborted) setRows({ state: "error" });
      });
    return () => controller.abort();
  }, [termId]);

  if (rows.state === "loading") return <p className="mt-3" role="status">Učitavanje evidencije…</p>;
  if (rows.state !== "ready") return <p className="mt-3" role="alert">Evidencija nije mogla da se učita.</p>;

  return (
    <ul className="mt-3 divide-y divide-slate-200">
      {rows.data.map((row) => <AttendanceRow key={row.scheduleEntryId} row={row} />)}
    </ul>
  );
}

function AttendanceRow({ row }: { row: Row }) {
  const [status, setStatus] = useState(row.status);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<"saved" | "error" | null>(null);

  async function save(nextStatus: Status) {
    setSaving(true);
    setFeedback(null);
    try {
      const result = await fetchJson<{ status: Status }>("/api/attendance", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scheduleEntryId: row.scheduleEntryId, status: nextStatus }),
      });
      setStatus(result.status);
      setFeedback("saved");
    } catch {
      setFeedback("error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <li className="flex flex-wrap items-center justify-between gap-3 py-4">
      <div>
        <p className="font-medium">{row.fullName}</p>
        <p className="text-sm text-slate-600">{row.department} · {status ? statusLabels[status] : "Nije evidentirano"}</p>
      </div>
      <div className="flex gap-2" role="group" aria-label={row.fullName}>
        {(["present", "absent"] as const).map((value) => (
          <button
            key={value}
            type="button"
            aria-pressed={status === value}
            disabled={saving}
            className="rounded border border-slate-400 px-3 py-1 aria-pressed:bg-slate-900 aria-pressed:text-white disabled:opacity-60"
            onClick={() => void save(value)}
          >
            {statusLabels[value]}
          </button>
        ))}
      </div>
      {saving && <p className="w-full text-sm" role="status">Čuvanje…</p>}
      {feedback === "saved" && <p className="w-full text-sm text-emerald-700" role="status">Prisustvo je sačuvano.</p>}
      {feedback === "error" && <p className="w-full text-sm text-red-700" role="alert">Čuvanje nije uspelo. Pokušajte ponovo.</p>}
    </li>
  );
}
