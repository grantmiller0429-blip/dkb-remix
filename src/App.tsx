import { useState, type FormEvent } from "react";
import { DkbLogo } from "./components/logo";

export default function App() {
  const [page, setPage] = useState<"login" | "dashboard">("login");
  const [id, setId] = useState("");
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");

  function handleLogin(e: FormEvent) {
    e.preventDefault();
    if (!id.trim() || !pin) {
      setError("Bitte Online-ID und PIN eingeben.");
      return;
    }
    setError("");
    setPage("dashboard");
  }

  if (page === "dashboard") {
    return (
      <div className="min-h-screen bg-[#f5f7fa]">
        <header className="border-b border-[#e0e6ed] bg-white">
          <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4">
            <DkbLogo className="h-9" />
            <span className="text-sm text-[#5a6a7a]">Prototyp</span>
          </div>
          <div className="h-1 bg-[#003366]" />
        </header>
        <main className="mx-auto max-w-5xl px-4 py-8">
          <h1 className="text-3xl font-normal text-[#003366]">Willkommen bei DKB</h1>
          <p className="mt-2 text-[#5a6a7a]">Das kann Bank – Demo-Kontenübersicht</p>
          <div className="mt-8 grid gap-4 sm:grid-cols-2">
            <div className="rounded border border-[#e0e6ed] bg-white p-5 shadow-sm">
              <p className="text-sm text-[#5a6a7a]">Girokonto</p>
              <p className="mt-1 text-2xl font-semibold text-[#003366]">12.450,67 €</p>
            </div>
            <div className="rounded border border-[#e0e6ed] bg-white p-5 shadow-sm">
              <p className="text-sm text-[#5a6a7a]">Tagesgeld</p>
              <p className="mt-1 text-2xl font-semibold text-[#003366]">8.200,00 €</p>
            </div>
          </div>
          <div className="mt-8 rounded border border-[#e0e6ed] bg-white p-5">
            <h2 className="font-semibold text-[#003366]">Letzte Umsätze</h2>
            <ul className="mt-3 space-y-2 text-sm">
              <li className="flex justify-between"><span>REWE Markt</span><span className="text-red-600">-42,80 €</span></li>
              <li className="flex justify-between"><span>Gehalt</span><span className="text-green-600">+3.200,00 €</span></li>
              <li className="flex justify-between"><span>Miete</span><span className="text-red-600">-890,00 €</span></li>
            </ul>
          </div>
          <button onClick={() => setPage("login")} className="mt-6 text-sm text-[#0066CC] underline">Abmelden</button>
        </main>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-white">
      <header className="border-b border-[#e0e6ed]">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4">
          <DkbLogo className="h-9" />
          <p className="text-sm text-[#5a6a7a]">Sicherer Bereich</p>
        </div>
        <div className="h-1 bg-[#003366]" />
      </header>
      <main className="mx-auto grid w-full max-w-5xl flex-1 gap-10 px-4 py-10 lg:grid-cols-2">
        <form onSubmit={handleLogin} className="space-y-4">
          <h1 className="text-4xl font-normal">Anmelden</h1>
          <p className="text-sm text-[#5a6a7a]">DKB Online-Banking Prototyp. Beliebige Online-ID und PIN funktionieren.</p>
          {error ? <div className="rounded border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div> : null}
          <div>
            <label className="mb-1 block text-sm font-semibold">Online-ID</label>
            <input value={id} onChange={(e) => setId(e.target.value)} className="h-11 w-full rounded border border-[#e0e6ed] px-3 focus:border-[#0066CC] focus:outline-none" />
          </div>
          <div>
            <label className="mb-1 block text-sm font-semibold">PIN</label>
            <input type="password" value={pin} onChange={(e) => setPin(e.target.value)} className="h-11 w-full rounded border border-[#e0e6ed] px-3 focus:border-[#0066CC] focus:outline-none" />
          </div>
          <button type="submit" className="h-11 min-w-40 rounded bg-[#003366] px-6 font-semibold text-white hover:bg-[#002244]">Anmelden</button>
        </form>
        <aside className="border-[#e0e6ed] lg:border-l lg:pl-10">
          <h2 className="text-lg font-semibold text-[#003366]">Hilfe zur Anmeldung</h2>
          <ul className="mt-3 space-y-3 text-sm leading-6">
            <li>Dies ist ein Design-Prototyp. Kein echtes Konto ist verbunden.</li>
            <li>DKB – Das kann Bank.</li>
          </ul>
        </aside>
      </main>
      <footer className="bg-[#f5f7fa] px-4 py-6 text-center text-xs text-[#5a6a7a]">
        Deutsche Kreditbank AG. Prototyp-Remix, keine echte Banking-Sitzung.
      </footer>
    </div>
  );
}
