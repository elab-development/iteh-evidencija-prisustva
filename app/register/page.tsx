"use client";

import { useState, type FormEvent } from "react";

type Submission = { kind: "success" | "error"; message: string } | null;

export default function RegisterPage() {
  const [submitting, setSubmitting] = useState(false);
  const [submission, setSubmission] = useState<Submission>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setSubmitting(true);
    setSubmission(null);

    const formData = new FormData(form);
    try {
      const response = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: formData.get("fullName"),
          email: formData.get("email"),
          password: formData.get("password"),
        }),
      });
      const result = await response.json() as { message?: string; error?: string };
      if (!response.ok) {
        setSubmission({ kind: "error", message: result.error ?? "Registracija nije uspela." });
        return;
      }
      form.reset();
      setSubmission({ kind: "success", message: result.message ?? "Registracija je uspešna." });
    } catch {
      setSubmission({ kind: "error", message: "Nije moguće povezati se sa serverom. Pokušajte ponovo." });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="mx-auto max-w-lg px-5 py-16">
      <a href="/" className="text-sm text-slate-600 underline hover:text-slate-900">← Nazad na evidenciju</a>
      <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <h1 className="text-3xl font-bold tracking-tight">Kreirajte nalog</h1>
        <p className="mt-2 text-slate-600">Unesite podatke da biste se registrovali kao zaposleni.</p>
        <form className="mt-7 space-y-5" onSubmit={handleSubmit}>
          <label className="block text-sm font-medium" htmlFor="fullName">
            Ime i prezime
            <input id="fullName" name="fullName" type="text" autoComplete="name" required minLength={2} maxLength={100}
              className="mt-1.5 block w-full rounded-lg border border-slate-300 px-3 py-2.5 font-normal outline-none focus:border-slate-700 focus:ring-2 focus:ring-slate-200" />
          </label>
          <label className="block text-sm font-medium" htmlFor="email">
            Email adresa
            <input id="email" name="email" type="email" autoComplete="email" required maxLength={254}
              className="mt-1.5 block w-full rounded-lg border border-slate-300 px-3 py-2.5 font-normal outline-none focus:border-slate-700 focus:ring-2 focus:ring-slate-200" />
          </label>
          <label className="block text-sm font-medium" htmlFor="password">
            Lozinka
            <input id="password" name="password" type="password" autoComplete="new-password" required minLength={8} maxLength={128}
              className="mt-1.5 block w-full rounded-lg border border-slate-300 px-3 py-2.5 font-normal outline-none focus:border-slate-700 focus:ring-2 focus:ring-slate-200" />
            <span className="mt-1 block font-normal text-slate-600">Najmanje 8 znakova.</span>
          </label>
          {submission && (
            <p role={submission.kind === "error" ? "alert" : "status"}
              className={submission.kind === "error" ? "text-sm text-red-700" : "text-sm text-emerald-800"}>
              {submission.message}
            </p>
          )}
          <button type="submit" disabled={submitting}
            className="w-full rounded-lg bg-slate-900 px-4 py-3 font-semibold text-white hover:bg-slate-700 disabled:cursor-wait disabled:opacity-60">
            {submitting ? "Registracija u toku…" : "Registruj se"}
          </button>
        </form>
        <p className="mt-5 text-sm text-slate-600">
          Već imate nalog? <a href="/login" className="font-medium text-slate-900 underline">Prijavite se</a>
        </p>
      </section>
    </main>
  );
}
