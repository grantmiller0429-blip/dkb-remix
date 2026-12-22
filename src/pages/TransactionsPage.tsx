import { useEffect, useState } from "react";
import { ArrowDownLeft, ArrowUpRight, Download, Search, X } from "lucide-react";
import type { Account, Transaction, TransactionCategory } from "@shared/types";
import { useApp } from "@/context/AppContext";
import { api } from "@/lib/api";
import {
  CATEGORY_LABELS,
  formatDateDe,
  formatSignedCurrency,
} from "@/lib/format";

export function TransactionsPage() {
  const { privacyMode, dataVersion, toast } = useApp();
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [accountId, setAccountId] = useState("all");
  const [category, setCategory] = useState("all");
  const [direction, setDirection] = useState("all");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<Transaction | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    void api.accounts().then((res) => setAccounts(res.accounts)).catch(() => {});
  }, [dataVersion]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    const timer = window.setTimeout(() => {
      api
        .transactions({ accountId, category, direction, q: query })
        .then((res) => {
          if (active) setTransactions(res.transactions);
        })
        .catch((err) => {
          if (active) toast(err instanceof Error ? err.message : "Fehler beim Laden.", "error");
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }, 120);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [accountId, category, direction, query, dataVersion, toast]);

  function exportCsv() {
    const header = ["Buchungsdatum", "Empfaenger/Absender", "Verwendungszweck", "Kategorie", "Betrag EUR", "Status"];
    const rows = transactions.map((t) => [
      t.bookingDate,
      `"${t.counterparty.replace(/"/g, '""')}"`,
      `"${t.purpose.replace(/"/g, '""')}"`,
      CATEGORY_LABELS[t.category],
      t.amount.toFixed(2).replace(".", ","),
      t.status === "pending" ? "Vorgemerkt" : "Gebucht",
    ]);
    const csv = [header.join(";"), ...rows.map((r) => r.join(";"))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "dkb-demo-umsaetze.csv";
    a.click();
    URL.revokeObjectURL(url);
    toast("CSV-Export heruntergeladen.", "info");
  }

  return (
    <div className="space-y-5">
      {/* Filter Bar */}
      <div className="dkb-card p-4 sm:p-5">
        <div className="grid gap-3 md:grid-cols-12">
          <div className="relative md:col-span-5">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-muted" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Suchen nach Empfänger, Zweck, IBAN …"
              className="dkb-input pl-10"
            />
          </div>
          <div className="md:col-span-3">
            <select
              value={accountId}
              onChange={(e) => setAccountId(e.target.value)}
              className="dkb-input"
            >
              <option value="all">Alle Konten</option>
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </div>
          <div className="md:col-span-2">
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="dkb-input"
            >
              <option value="all">Alle Kategorien</option>
              {(Object.keys(CATEGORY_LABELS) as TransactionCategory[]).map((cat) => (
                <option key={cat} value={cat}>
                  {CATEGORY_LABELS[cat]}
                </option>
              ))}
            </select>
          </div>
          <div className="flex gap-2 md:col-span-2">
            <select
              value={direction}
              onChange={(e) => setDirection(e.target.value)}
              className="dkb-input"
            >
              <option value="all">Alle</option>
              <option value="in">Einnahmen</option>
              <option value="out">Ausgaben</option>
            </select>
          </div>
        </div>

        <div className="mt-3 flex items-center justify-between border-t border-line pt-3 text-xs text-muted dark:border-slate-800 dark:text-slate-400">
          <span>{transactions.length} Umsätze gefunden</span>
          <button
            type="button"
            onClick={exportCsv}
            className="inline-flex items-center gap-1.5 font-semibold text-dkb hover:underline cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            Als CSV exportieren
          </button>
        </div>
      </div>

      {/* Table */}
      <div className="dkb-card overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-sm text-muted">Umsätze werden geladen …</div>
        ) : transactions.length === 0 ? (
          <div className="p-10 text-center text-sm text-muted">
            Keine Umsätze für die ausgewählten Filter gefunden.
          </div>
        ) : (
          <div className="divide-y divide-line dark:divide-slate-800">
            {transactions.map((tx) => {
              const incoming = tx.amount > 0;
              const accName = accounts.find((a) => a.id === tx.accountId)?.name ?? "";
              return (
                <button
                  key={tx.id}
                  type="button"
                  onClick={() => setSelected(tx)}
                  className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left transition-colors hover:bg-canvas dark:hover:bg-slate-800/40 cursor-pointer"
                >
                  <div className="flex min-w-0 items-center gap-3.5">
                    <div
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                        incoming
                          ? "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400"
                          : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                      }`}
                    >
                      {incoming ? (
                        <ArrowDownLeft className="h-5 w-5" />
                      ) : (
                        <ArrowUpRight className="h-5 w-5" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="truncate text-sm font-semibold text-ink dark:text-white">
                          {tx.counterparty}
                        </span>
                        {tx.status === "pending" ? (
                          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800 dark:bg-amber-500/20 dark:text-amber-300">
                            Vorgemerkt
                          </span>
                        ) : null}
                      </div>
                      <p className="mt-0.5 truncate text-xs text-muted dark:text-slate-400">
                        {tx.purpose}
                      </p>
                      <p className="mt-0.5 text-[11px] text-muted/80 dark:text-slate-500">
                        {formatDateDe(tx.bookingDate)} · {accName} · {CATEGORY_LABELS[tx.category]}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`tabular-nums shrink-0 text-sm font-bold sm:text-base ${
                      incoming ? "text-emerald-600 dark:text-emerald-400" : "text-ink dark:text-slate-100"
                    }`}
                  >
                    {formatSignedCurrency(tx.amount, privacyMode)}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Detail Drawer */}
      {selected ? (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-slate-950/50 backdrop-blur-sm"
          onClick={() => setSelected(null)}
        >
          <div
            className="animate-fade-in flex h-full w-full max-w-md flex-col bg-white p-6 shadow-2xl dark:bg-[#0d1f36]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-line pb-4 dark:border-slate-700">
              <h2 className="text-lg font-bold text-ink dark:text-white">Umsatzdetails</h2>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="rounded-lg p-1.5 text-muted hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-6 text-center">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted dark:text-slate-400">
                {selected.status === "pending" ? "Vorgemerkter Betrag" : "Gebuchter Betrag"}
              </p>
              <p
                className={`tabular-nums mt-2 text-3xl font-extrabold ${
                  selected.amount > 0 ? "text-emerald-600 dark:text-emerald-400" : "text-ink dark:text-white"
                }`}
              >
                {formatSignedCurrency(selected.amount, privacyMode)}
              </p>
              <p className="mt-1 text-sm font-medium text-muted dark:text-slate-300">
                {selected.counterparty}
              </p>
            </div>

            <dl className="mt-8 space-y-4 text-sm">
              <div className="flex justify-between gap-4 border-b border-line pb-3 dark:border-slate-800">
                <dt className="text-muted dark:text-slate-400">Verwendungszweck</dt>
                <dd className="text-right font-medium text-ink dark:text-white">{selected.purpose}</dd>
              </div>
              <div className="flex justify-between gap-4 border-b border-line pb-3 dark:border-slate-800">
                <dt className="text-muted dark:text-slate-400">Buchungsdatum</dt>
                <dd className="tabular-nums font-medium text-ink dark:text-white">
                  {formatDateDe(selected.bookingDate)}
                </dd>
              </div>
              <div className="flex justify-between gap-4 border-b border-line pb-3 dark:border-slate-800">
                <dt className="text-muted dark:text-slate-400">Wertstellung (Valuta)</dt>
                <dd className="tabular-nums font-medium text-ink dark:text-white">
                  {formatDateDe(selected.valutaDate)}
                </dd>
              </div>
              <div className="flex justify-between gap-4 border-b border-line pb-3 dark:border-slate-800">
                <dt className="text-muted dark:text-slate-400">Kategorie</dt>
                <dd className="font-medium text-ink dark:text-white">
                  {CATEGORY_LABELS[selected.category]}
                </dd>
              </div>
              {selected.counterpartyIban ? (
                <div className="flex justify-between gap-4 border-b border-line pb-3 dark:border-slate-800">
                  <dt className="text-muted dark:text-slate-400">IBAN</dt>
                  <dd className="font-mono text-xs font-medium text-ink dark:text-white">
                    {selected.counterpartyIban}
                  </dd>
                </div>
              ) : null}
              {selected.counterpartyBic ? (
                <div className="flex justify-between gap-4 border-b border-line pb-3 dark:border-slate-800">
                  <dt className="text-muted dark:text-slate-400">BIC</dt>
                  <dd className="font-mono text-xs font-medium text-ink dark:text-white">
                    {selected.counterpartyBic}
                  </dd>
                </div>
              ) : null}
            </dl>
          </div>
        </div>
      ) : null}
    </div>
  );
}
