import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { Wordmark } from "@/components/logo";

export const Route = createFileRoute("/")({ component: LoginPage });

function LoginPage() {
  const navigate = useNavigate();
  const [id, setId] = useState("");
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");

  function handleLogin(event: FormEvent) {
    event.preventDefault();
    if (!id.trim() || !pin) {
      setError("Bitte Online-ID und PIN eingeben.");
      return;
    }
    void navigate({ to: "/dashboard" });
  }

  return (
    <div className="flex min-h-screen flex-col bg-white">
      <header className="border-b border-line">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4">
          <Wordmark />
          <p className="text-sm text-muted">Sicherer Bereich</p>
        </div>
        <div className="h-1 bg-dkb" />
      </header>

      <main className="mx-auto grid w-full max-w-5xl flex-1 gap-10 px-4 py-10 lg:grid-cols-2">
        <form onSubmit={handleLogin} className="space-y-4">
          <h1 className="text-4xl font-normal text-ink">Anmelden</h1>
          <p className="text-sm text-muted">DKB Online-Banking Prototyp. Beliebige Online-ID und PIN funktionieren.</p>

          {error ? <div className="rounded border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div> : null}

          <div>
            <label className="mb-1 block text-sm font-semibold">Online-ID</label>
            <input value={id} onChange={(e) => setId(e.target.value)} className="h-11 w-full rounded border border-line px-3 focus:border-dkb-bright focus:outline-none" />
          </div>

          <div>
            <label className="mb-1 block text-sm font-semibold">PIN</label>
            <input type="password" value={pin} onChange={(e) => setPin(e.target.value)} className="h-11 w-full rounded border border-line px-3 focus:border-dkb-bright focus:outline-none" />
          </div>

          <button type="submit" className="h-11 min-w-40 rounded bg-dkb px-6 font-semibold text-white hover:bg-dkb-deep">
            Anmelden
          </button>
        </form>

        <aside className="border-line lg:border-l lg:pl-10">
          <h2 className="text-lg font-semibold text-dkb">Hilfe zur Anmeldung</h2>
          <ul className="mt-3 space-y-3 text-sm leading-6">
            <li>Dies ist ein Design-Prototyp. Kein echtes Konto ist verbunden.</li>
            <li>DKB – Das kann Bank.</li>
          </ul>
        </aside>
      </main>

      <footer className="bg-paper px-4 py-6 text-center text-xs text-muted">
        Deutsche Kreditbank AG. Prototyp-Remix, keine echte Banking-Sitzung.
      </footer>
    </div>
  );
}
