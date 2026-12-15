import type { Metadata } from "next";
import type { ReactNode } from "react";
import { AuthStatus } from "./auth-status";
import "./globals.css";

export const metadata: Metadata = { title: "Evidencija prisustva" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="sr-Latn">
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased">
        <header className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-5 py-4">
          <a href="/" className="text-sm font-semibold tracking-tight text-slate-800">Evidencija prisustva</a>
          <div className="flex flex-wrap items-center justify-end gap-4">
            <nav aria-label="Glavna navigacija" className="flex items-center gap-3 text-sm font-medium text-slate-600">
              <a href="/calendar" className="hover:text-slate-950">Kalendar</a>
              <a href="/attendance" className="hover:text-slate-950">Prisustvo</a>
            </nav>
            <AuthStatus />
          </div>
        </header>
        {children}
      </body>
    </html>
  );
}
