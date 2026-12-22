import { createFileRoute } from "@tanstack/react-router";
import { Wordmark } from "@/components/logo";

export const Route = createFileRoute("/dashboard")({ component: Dashboard });

function Dashboard() {
  return (
    <div className="min-h-screen bg-paper">
      <header className="border-b border-line bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4">
          <Wordmark />
          <span className="text-sm text-muted">Prototyp</span>
        </div>
        <div className="h-1 bg-dkb" />
      </header>

      <main className="mx-auto max-w-5xl px-4 py-8">
        <h1 className="text-3xl font-normal text-dkb">Willkommen bei DKB</h1>
        <p className="mt-2 text-muted">Das kann Bank – Demo-Kontenübersicht</p>

        <div className="mt-8 grid gap-4 sm:grid-cols-2">
          <div className="rounded border border-line bg-white p-5 shadow-sm">
            <p className="text-sm text-muted">Girokonto</p>
            <p className="mt-1 text-2xl font-semibold text-dkb">12.450,67 €</p>
          </div>
          <div className="rounded border border-line bg-white p-5 shadow-sm">
            <p className="text-sm text-muted">Tagesgeld</p>
            <p className="mt-1 text-2xl font-semibold text-dkb">8.200,00 €</p>
          </div>
        </div>

        <div className="mt-8 rounded border border-line bg-white p-5">
          <h2 className="font-semibold text-dkb">Letzte Umsätze</h2>
          <ul className="mt-3 space-y-2 text-sm">
            <li className="flex justify-between"><span>REWE Markt</span><span className="text-red-600">-42,80 €</span></li>
            <li className="flex justify-between"><span>Gehalt</span><span className="text-green-600">+3.200,00 €</span></li>
            <li className="flex justify-between"><span>Miete</span><span className="text-red-600">-890,00 €</span></li>
          </ul>
        </div>
      </main>
    </div>
  );
}
