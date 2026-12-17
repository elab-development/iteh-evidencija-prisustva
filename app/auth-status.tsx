"use client";

import { useEffect, useState } from "react";

type User = {
  id: string;
  fullName: string;
  email: string;
  role: { code: string; name: string };
};

type SessionState = "loading" | "anonymous" | "authenticated";

export function AuthStatus() {
  const [state, setState] = useState<SessionState>("loading");
  const [user, setUser] = useState<User | null>(null);
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/auth/me", { cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) {
          setUser(null);
          setState("anonymous");
          return;
        }
        const result = await response.json() as { user: User };
        setUser(result.user);
        setState("authenticated");
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setError("Sesiju trenutno nije moguće proveriti.");
          setState("anonymous");
        }
      });
    return () => controller.abort();
  }, []);

  async function logout() {
    setSigningOut(true);
    setError("");
    try {
      const response = await fetch("/api/auth/logout", { method: "POST" });
      if (!response.ok) {
        throw new Error("Odjava nije uspela.");
      }
      setUser(null);
      setState("anonymous");
      if (window.location.pathname === "/admin") window.location.assign("/");
    } catch {
      setError("Odjava trenutno nije uspela. Pokušajte ponovo.");
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <div className="flex min-h-10 items-center justify-end gap-3 text-sm">
      {state === "loading" && <span className="text-slate-500" role="status">Provera sesije…</span>}
      {state === "anonymous" && (
        <>
          <a className="font-medium text-slate-700 underline underline-offset-4" href="/login">Prijava</a>
          <a className="font-medium text-slate-700 underline underline-offset-4" href="/register">Registracija</a>
        </>
      )}
      {state === "authenticated" && user && (
        <>
          {user.role.code === "administrator" && (
            <a className="font-medium text-slate-700 underline underline-offset-4" href="/admin">Administracija</a>
          )}
          <span aria-live="polite" className="text-right">
            <span className="block font-medium">{user.fullName}</span>
            <span className="block text-xs text-slate-600">{user.role.name}</span>
          </span>
          <button type="button" onClick={logout} disabled={signingOut}
            className="rounded-lg border border-slate-300 px-3 py-2 font-medium hover:bg-slate-100 disabled:opacity-60">
            {signingOut ? "Odjava…" : "Odjavi se"}
          </button>
        </>
      )}
      {error && <span className="max-w-36 text-xs text-red-700" role="alert">{error}</span>}
    </div>
  );
}
