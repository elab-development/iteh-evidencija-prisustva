"use client";

import { useState, type FormEvent } from "react";

export default function LoginPage() {
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);
    setSubmitting(true);
    setError("");

    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: formData.get("email"), password: formData.get("password") }),
      });
      const result = await response.json() as { error?: string };
      if (!response.ok) {
        setError(result.error ?? "Prijavljivanje nije uspelo.");
        return;
      }
      window.location.assign("/");
    } catch {
      setError("Nije moguće povezati se sa serverom. Pokušajte ponovo.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="mx-auto max-w-lg px-5 py-16">
      <a href="/" className="text-sm text-slate-600 underline hover:text-slate-900">← Nazad na evidenciju</a>
      <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <h1 className="text-3xl font-bold tracking-tight">Prijava</h1>
        <p className="mt-2 text-slate-600">Prijavite se email adresom i lozinkom.</p>
        <form className="mt-7 space-y-5" onSubmit={handleSubmit}>
          <label className="block text-sm font-medium" htmlFor="email">
            Email adresa
            <input id="email" name="email" type="email" autoComplete="email" required maxLength={254}
              className="mt-1.5 block w-full rounded-lg border border-slate-300 px-3 py-2.5 font-normal outline-none focus:border-slate-700 focus:ring-2 focus:ring-slate-200" />
          </label>
          <label className="block text-sm font-medium" htmlFor="password">
            Lozinka
            <input id="password" name="password" type="password" autoComplete="current-password" required maxLength={128}
              className="mt-1.5 block w-full rounded-lg border border-slate-300 px-3 py-2.5 font-normal outline-none focus:border-slate-700 focus:ring-2 focus:ring-slate-200" />
          </label>
          {error && <p className="text-sm text-red-700" role="alert">{error}</p>}
          <button type="submit" disabled={submitting}
            className="w-full rounded-lg bg-slate-900 px-4 py-3 font-semibold text-white hover:bg-slate-700 disabled:cursor-wait disabled:opacity-60">
            {submitting ? "Prijava u toku…" : "Prijavi se"}
          </button>
        </form>
        <p className="mt-5 text-sm text-slate-600">
          Nemate nalog? <a href="/register" className="font-medium text-slate-900 underline">Registrujte se</a>
        </p>
      </section>
    </main>
  );
}
