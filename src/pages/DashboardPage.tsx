import { useEffect, useState, type FormEvent } from "react";
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowRight,
  ArrowUpRight,
  Check,
  Copy,
  CreditCard,
  Lock,
  Pencil,
  PiggyBank,
  TrendingUp,
  Wallet,
} from "lucide-react";
import type { Account, AccountsSummaryResponse, AnalyticsResponse, Transaction, TransferPayload } from "@shared/types";
import type { AppRoute } from "@/components/AppShell";
import {
  TransactionPasscodeModal,
  type TransactionPreview,
} from "@/components/TransactionPasscodeModal";
import { useApp } from "@/context/AppContext";
import {
  api,
  TRANSACTIONS_LOCKED,
  TRANSACTIONS_LOCKED_MESSAGE,
  TRANSFER_SCA_THRESHOLD,
} from "@/lib/api";
import {
  CATEGORY_LABELS,
  formatCurrency,
  formatDateDe,
  formatPercent,
  formatSignedCurrency,
  formatUserError,
  parseLocaleAmount,
} from "@/lib/format";

const ACCOUNT_GRADIENTS: Record<Account["color"], string> = {
  sky: "from-[#148dea] to-[#0b68b3]",
  teal: "from-[#0d9488] to-[#0f766e]",
  navy: "from-[#0f294a] to-[#1a4375]",
  slate: "from-[#334155] to-[#1e293b]",
};

export function DashboardPage({ onNavigate }: { onNavigate: (r: AppRoute) => void }) {
  const { privacyMode, dataVersion, refreshData, toast } = useApp();
  const [summary, setSummary] = useState<AccountsSummaryResponse | null>(null);
  const [recentTx, setRecentTx] = useState<Transaction[]>([]);
  const [analytics, setAnalytics] = useState<AnalyticsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");

  // Quick internal transfer
  const [qtFrom, setQtFrom] = useState("acc-giro");
  const [qtTo, setQtTo] = useState("acc-tagesgeld");
  const [qtAmount, setQtAmount] = useState("250");
  const [pendingQuickTransfer, setPendingQuickTransfer] = useState<{
    payload: TransferPayload;
    preview: TransactionPreview;
  } | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([api.accounts(), api.transactions({ limit: 6 }), api.analytics()])
      .then(([acc, tx, an]) => {
        if (!active) return;
        setSummary(acc);
        setRecentTx(tx.transactions);
        setAnalytics(an);
        setQtFrom((current) =>
          acc.accounts.some((a) => a.id === current) ? current : acc.accounts[0]?.id ?? ""
        );
        setQtTo((current) =>
          acc.accounts.some((a) => a.id === current)
            ? current
            : acc.accounts[1]?.id ?? acc.accounts[0]?.id ?? ""
        );
      })
      .catch((err) => {
        if (!active) return;
        toast(formatUserError(err, "Daten konnten nicht geladen werden."), "error");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [dataVersion, toast]);

  function copyIban(acc: Account) {
    void navigator.clipboard?.writeText(acc.iban);
    setCopiedId(acc.id);
    toast(`IBAN kopiert: ${acc.name}`, "info");
    window.setTimeout(() => setCopiedId(null), 1800);
  }

  async function saveRename(accId: string) {
    if (!editName.trim()) {
      setEditingId(null);
      return;
    }
    try {
      await api.renameAccount(accId, editName.trim());
      setEditingId(null);
      refreshData();
      toast("Kontoname aktualisiert.");
    } catch (err) {
      toast(formatUserError(err, "Speichern fehlgeschlagen."), "error");
    }
  }

  function handleQuickTransfer(e: FormEvent) {
    e.preventDefault();
    if (TRANSACTIONS_LOCKED) {
      toast(TRANSACTIONS_LOCKED_MESSAGE, "info");
      return;
    }
    const numeric = parseLocaleAmount(qtAmount);
    if (!Number.isFinite(numeric) || numeric <= 0) {
      toast("Bitte einen gültigen Betrag größer als 0 € eingeben.", "error");
      return;
    }
    const source = summary?.accounts.find((a) => a.id === qtFrom);
    const dest = summary?.accounts.find((a) => a.id === qtTo);
    if (!source || !dest || source.id === dest.id) {
      toast("Bitte zwei verschiedene eigene Konten auswählen.", "error");
      return;
    }
    if (source.availableBalance + 0.0001 < numeric) {
      toast("Das verfügbare Guthaben reicht für diese Umbuchung nicht aus.", "error");
      return;
    }

    setPendingQuickTransfer({
      payload: {
        fromAccountId: source.id,
        toAccountId: dest.id,
        mode: "internal",
        amount: numeric,
        purpose: "Schnell-Umbuchung",
      },
      preview: {
        title: "Schnell-Umbuchung",
        subtitle: "Sofortige Umbuchung zwischen eigenen Konten",
        amount: numeric,
        details: [
          { label: "Von Konto", value: source.name },
          { label: "Auf Konto", value: dest.name },
          { label: "Verwendungszweck", value: "Schnell-Umbuchung" },
        ],
        scaCode:
          numeric >= TRANSFER_SCA_THRESHOLD
            ? String(Math.floor(10 + Math.random() * 89))
            : undefined,
      },
    });
  }

  async function handleConfirmQuickTransfer(passcode: string) {
    if (!pendingQuickTransfer) return;
    const res = await api.transfer(pendingQuickTransfer.payload, passcode);
    setPendingQuickTransfer(null);
    toast(res.message);
    setQtAmount("");
    refreshData();
  }

  if (loading && !summary) {
    return (
      <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="dkb-card h-36 animate-pulse bg-slate-200/70 dark:bg-slate-800/60" />
        ))}
      </div>
    );
  }

  const maxMonthly = Math.max(
    ...(analytics?.monthly.flatMap((m) => [m.income, m.expenses]) ?? [1000])
  );

  return (
    <div className="space-y-6">
      {/* Hero Net Worth Banner */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-dkb-navy via-[#0e2e57] to-[#148dea] p-6 text-white shadow-lg sm:p-8">
        <div className="pointer-events-none absolute -top-24 -right-24 h-72 w-72 rounded-full bg-white/10 blur-3xl" />
        <div className="relative flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-sky-200">
              Gesamtvermögen (Konten & Depot)
            </p>
            <p className="tabular-nums mt-2 text-4xl font-extrabold tracking-tight sm:text-5xl">
              {formatCurrency(summary?.totalAssets ?? 0, privacyMode)}
            </p>
            <div className="mt-4 flex flex-wrap gap-3 text-sm">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 backdrop-blur-sm">
                <Wallet className="h-4 w-4 text-sky-200" />
                Liquidität:{" "}
                <strong className="tabular-nums">
                  {formatCurrency(summary?.totalLiquidity ?? 0, privacyMode)}
                </strong>
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 backdrop-blur-sm">
                <TrendingUp className="h-4 w-4 text-emerald-300" />
                Depot:{" "}
                <strong className="tabular-nums">
                  {formatCurrency(summary?.depotValue ?? 0, privacyMode)}
                </strong>{" "}
                <span className="tabular-nums text-emerald-200">
                  ({formatPercent(summary?.depotGainPct ?? 0)})
                </span>
              </span>
            </div>
          </div>

          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={() => onNavigate("transfers")}
              className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-dkb-navy transition hover:bg-sky-50 cursor-pointer"
            >
              <ArrowLeftRight className="h-4 w-4" />
              Überweisen
            </button>
            <button
              type="button"
              onClick={() => onNavigate("cards")}
              className="inline-flex items-center gap-2 rounded-xl bg-white/15 px-4 py-2.5 text-sm font-semibold text-white backdrop-blur-sm transition hover:bg-white/25 cursor-pointer"
            >
              <CreditCard className="h-4 w-4" />
              Karten
            </button>
            <button
              type="button"
              onClick={() => onNavigate("depot")}
              className="inline-flex items-center gap-2 rounded-xl bg-white/15 px-4 py-2.5 text-sm font-semibold text-white backdrop-blur-sm transition hover:bg-white/25 cursor-pointer"
            >
              <TrendingUp className="h-4 w-4" />
              Depot
            </button>
          </div>
        </div>
      </div>

      {/* Accounts Grid */}
      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-bold text-ink dark:text-white">Meine Konten</h2>
          <button
            type="button"
            onClick={() => onNavigate("transactions")}
            className="inline-flex items-center gap-1 text-sm font-semibold text-dkb hover:underline cursor-pointer"
          >
            Alle Umsätze <ArrowRight className="h-4 w-4" />
          </button>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {summary?.accounts.map((acc) => (
            <div key={acc.id} className="dkb-card flex flex-col justify-between overflow-hidden">
              <div className={`bg-gradient-to-br ${ACCOUNT_GRADIENTS[acc.color]} p-4 text-white`}>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    {editingId === acc.id ? (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          void saveRename(acc.id);
                        }}
                        className="flex gap-1"
                      >
                        <input
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                          autoFocus
                          className="w-full rounded-md bg-white/20 px-2 py-0.5 text-sm font-semibold text-white placeholder-white/60 focus:outline-none focus:ring-2 focus:ring-white/60"
                        />
                        <button
                          type="submit"
                          className="rounded-md bg-white/25 px-2 py-0.5 text-xs font-bold hover:bg-white/35 cursor-pointer"
                        >
                          OK
                        </button>
                      </form>
                    ) : (
                      <div className="flex items-center gap-1.5">
                        <h3 className="truncate text-sm font-bold">{acc.name}</h3>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(acc.id);
                            setEditName(acc.name);
                          }}
                          title="Konto umbenennen"
                          className="rounded p-0.5 text-white/70 hover:bg-white/20 hover:text-white cursor-pointer"
                        >
                          <Pencil className="h-3 w-3" />
                        </button>
                      </div>
                    )}
                    <p className="mt-0.5 text-xs text-white/75">{acc.productName}</p>
                  </div>
                  {acc.type === "savings" ? (
                    <PiggyBank className="h-5 w-5 shrink-0 text-white/80" />
                  ) : acc.type === "credit" ? (
                    <CreditCard className="h-5 w-5 shrink-0 text-white/80" />
                  ) : (
                    <Wallet className="h-5 w-5 shrink-0 text-white/80" />
                  )}
                </div>

                <p className="tabular-nums mt-5 text-2xl font-bold tracking-tight">
                  {formatCurrency(acc.balance, privacyMode)}
                </p>
                {acc.interestRate ? (
                  <p className="mt-1 text-xs font-medium text-emerald-200">
                    {acc.interestRate.toFixed(2).replace(".", ",")} % Zinsen p.a.
                  </p>
                ) : acc.creditLimit ? (
                  <p className="mt-1 text-xs text-white/75">
                    Limit: {formatCurrency(acc.creditLimit, privacyMode)}
                  </p>
                ) : (
                  <p className="mt-1 text-xs text-white/75">
                    Verfügbar: {formatCurrency(acc.availableBalance, privacyMode)}
                  </p>
                )}
              </div>

              <div className="flex items-center justify-between gap-2 px-4 py-3 text-xs">
                <span className="truncate font-mono text-muted dark:text-slate-400">
                  {acc.iban.slice(0, 9)} •••• {acc.iban.slice(-4)}
                </span>
                <button
                  type="button"
                  onClick={() => copyIban(acc)}
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 font-semibold text-dkb transition hover:bg-dkb-soft dark:hover:bg-sky-500/15 cursor-pointer"
                >
                  {copiedId === acc.id ? (
                    <>
                      <Check className="h-3.5 w-3.5" /> Kopiert
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" /> IBAN
                    </>
                  )}
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Main Split: Recent Transactions + Right Rail */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Recent Transactions */}
        <section className="dkb-card p-5 sm:p-6 lg:col-span-7">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-lg font-bold text-ink dark:text-white">Letzte Umsätze</h2>
            <button
              type="button"
              onClick={() => onNavigate("transactions")}
              className="text-sm font-semibold text-dkb hover:underline cursor-pointer"
            >
              Alle anzeigen
            </button>
          </div>

          <ul className="divide-y divide-line dark:divide-slate-800">
            {recentTx.map((tx) => {
              const incoming = tx.amount > 0;
              return (
                <li
                  key={tx.id}
                  onClick={() => onNavigate("transactions")}
                  className="flex cursor-pointer items-center justify-between gap-3 rounded-xl px-2 py-3.5 transition-colors hover:bg-canvas dark:hover:bg-slate-800/40"
                >
                  <div className="flex min-w-0 items-center gap-3">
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
                      <div className="flex items-center gap-2">
                        <p className="truncate text-sm font-semibold text-ink dark:text-white">
                          {tx.counterparty}
                        </p>
                        {tx.status === "pending" ? (
                          <span className="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800 dark:bg-amber-500/20 dark:text-amber-300">
                            Vorgemerkt
                          </span>
                        ) : null}
                      </div>
                      <p className="truncate text-xs text-muted dark:text-slate-400">
                        {formatDateDe(tx.bookingDate)} · {CATEGORY_LABELS[tx.category]}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`tabular-nums shrink-0 text-sm font-bold ${
                      incoming ? "text-emerald-600 dark:text-emerald-400" : "text-ink dark:text-slate-100"
                    }`}
                  >
                    {formatSignedCurrency(tx.amount, privacyMode)}
                  </span>
                </li>
              );
            })}
          </ul>
        </section>

        {/* Right Rail: Quick Transfer + Mini Cashflow */}
        <div className="space-y-6 lg:col-span-5">
          {/* Quick Internal Transfer */}
          <section className="dkb-card p-5 sm:p-6">
            <h2 className="text-lg font-bold text-ink dark:text-white">Schnell umbuchen</h2>
            <p className="mt-0.5 text-xs text-muted dark:text-slate-400">
              {TRANSACTIONS_LOCKED
                ? "Umbuchungen sind vorübergehend gesperrt."
                : "Sofortige Umbuchung zwischen deinen eigenen Konten"}
            </p>
            {TRANSACTIONS_LOCKED ? (
              <div
                role="status"
                className="mt-3 flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300"
              >
                <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Transaktionen sind derzeit gesperrt.</span>
              </div>
            ) : null}
            <form onSubmit={handleQuickTransfer} className="mt-4 space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-muted dark:text-slate-400">
                    Von
                  </label>
                  <select
                    value={qtFrom}
                    disabled={TRANSACTIONS_LOCKED}
                    onChange={(e) => setQtFrom(e.target.value)}
                    className="dkb-input !py-2 !text-sm disabled:opacity-60"
                  >
                    {summary?.accounts.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-muted dark:text-slate-400">
                    Auf
                  </label>
                  <select
                    value={qtTo}
                    disabled={TRANSACTIONS_LOCKED}
                    onChange={(e) => setQtTo(e.target.value)}
                    className="dkb-input !py-2 !text-sm disabled:opacity-60"
                  >
                    {summary?.accounts.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  inputMode="decimal"
                  disabled={TRANSACTIONS_LOCKED}
                  value={qtAmount}
                  onChange={(e) => setQtAmount(e.target.value)}
                  placeholder="Betrag in €"
                  className="dkb-input tabular-nums !py-2 disabled:opacity-60"
                />
                <button
                  type="submit"
                  disabled={TRANSACTIONS_LOCKED}
                  className="dkb-btn-primary shrink-0 !px-5"
                >
                  {TRANSACTIONS_LOCKED ? (
                    <>
                      <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                      Gesperrt
                    </>
                  ) : (
                    "Buchen"
                  )}
                </button>
              </div>
            </form>
          </section>

          {/* Mini Cashflow Chart */}
          <section className="dkb-card p-5 sm:p-6">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-ink dark:text-white">Cashflow</h2>
                <p className="text-xs text-muted dark:text-slate-400">
                  Einnahmen vs. Ausgaben (6 Monate)
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate("analytics")}
                className="text-xs font-semibold text-dkb hover:underline cursor-pointer"
              >
                Details
              </button>
            </div>

            <div className="flex h-36 items-end justify-between gap-2 pt-2">
              {analytics?.monthly.map((m) => {
                const incH = Math.max(8, Math.round((m.income / maxMonthly) * 100));
                const expH = Math.max(8, Math.round((m.expenses / maxMonthly) * 100));
                return (
                  <div key={m.month} className="flex flex-1 flex-col items-center gap-1.5">
                    <div className="flex h-28 w-full items-end justify-center gap-1">
                      <div
                        style={{ height: `${incH}%` }}
                        title={`Einnahmen: ${formatCurrency(m.income)}`}
                        className="w-2.5 rounded-t-md bg-emerald-500 transition-all"
                      />
                      <div
                        style={{ height: `${expH}%` }}
                        title={`Ausgaben: ${formatCurrency(m.expenses)}`}
                        className="w-2.5 rounded-t-md bg-dkb transition-all"
                      />
                    </div>
                    <span className="text-[11px] font-medium text-muted dark:text-slate-400">
                      {m.month}
                    </span>
                  </div>
                );
              })}
            </div>

            <div className="mt-4 flex items-center gap-4 border-t border-line pt-3 text-xs dark:border-slate-800">
              <span className="inline-flex items-center gap-1.5 text-muted dark:text-slate-400">
                <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" />
                Einnahmen
              </span>
              <span className="inline-flex items-center gap-1.5 text-muted dark:text-slate-400">
                <span className="h-2.5 w-2.5 rounded-sm bg-dkb" />
                Ausgaben
              </span>
            </div>
          </section>
        </div>
      </div>

      <TransactionPasscodeModal
        open={Boolean(pendingQuickTransfer)}
        preview={pendingQuickTransfer?.preview ?? null}
        onConfirm={handleConfirmQuickTransfer}
        onCancel={() => setPendingQuickTransfer(null)}
      />
    </div>
  );
}
