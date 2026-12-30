import { useEffect, useRef, useState, type FormEvent } from "react";
import { AlertCircle, ArrowDownRight, ArrowUpRight, Lock, TrendingUp, X } from "lucide-react";
import type { Account, DepotHolding, DepotResponse } from "@shared/types";
import {
  TransactionPasscodeModal,
  type TransactionPreview,
} from "@/components/TransactionPasscodeModal";
import { useApp } from "@/context/AppContext";
import { api, TRANSACTIONS_LOCKED, TRANSACTIONS_LOCKED_MESSAGE } from "@/lib/api";
import {
  formatCurrency,
  formatPercent,
  formatUserError,
  parseLocaleAmount,
} from "@/lib/format";

interface PendingDepotOrder {
  holding: DepotHolding;
  side: "buy" | "sell";
  quantity: number;
  accountId: string;
  preview: TransactionPreview;
}

export function DepotPage() {
  const { privacyMode, dataVersion, refreshData, toast } = useApp();
  const [depot, setDepot] = useState<DepotResponse | null>(null);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [loadError, setLoadError] = useState("");
  const [orderTarget, setOrderTarget] = useState<{
    holding: DepotHolding;
    side: "buy" | "sell";
  } | null>(null);
  const [settlementAccountId, setSettlementAccountId] = useState("");
  const [qty, setQty] = useState("1");
  const [orderError, setOrderError] = useState("");
  const [pendingOrder, setPendingOrder] = useState<PendingDepotOrder | null>(null);

  const orderDialogRef = useRef<HTMLDialogElement>(null);
  const qtyInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let active = true;
    setLoadError("");
    Promise.all([api.depot(), api.accounts()])
      .then(([depotRes, accountsRes]) => {
        if (!active) return;
        setDepot(depotRes);
        const nextAccounts = accountsRes.accounts;
        setAccounts(nextAccounts);
        setSettlementAccountId((current) => {
          if (nextAccounts.some((a) => a.id === current)) return current;
          const preferred =
            nextAccounts.find((a) => a.id === "acc-giro") ??
            nextAccounts.find((a) => a.type === "checking") ??
            nextAccounts[0];
          return preferred?.id ?? "";
        });
      })
      .catch((err: unknown) => {
        if (active) {
          setLoadError(formatUserError(err, "Depotdaten konnten nicht geladen werden."));
        }
      });
    return () => {
      active = false;
    };
  }, [dataVersion]);

  useEffect(() => {
    const dialog = orderDialogRef.current;
    if (!dialog) return;
    if (orderTarget && !pendingOrder) {
      if (!dialog.open) dialog.showModal();
      requestAnimationFrame(() => qtyInputRef.current?.focus());
    } else if (dialog.open) {
      dialog.close();
    }
  }, [orderTarget, pendingOrder]);

  const settlementAccount =
    accounts.find((a) => a.id === settlementAccountId) ?? accounts[0] ?? null;

  function openOrderModal(holding: DepotHolding, side: "buy" | "sell") {
    if (TRANSACTIONS_LOCKED) {
      toast(TRANSACTIONS_LOCKED_MESSAGE, "info");
      return;
    }
    setOrderError("");
    setQty("1");
    setOrderTarget({ holding, side });
  }

  function submitOrder(e: FormEvent) {
    e.preventDefault();
    setOrderError("");
    if (TRANSACTIONS_LOCKED) {
      setOrderError(TRANSACTIONS_LOCKED_MESSAGE);
      return;
    }
    if (!orderTarget) return;

    const quantity = parseLocaleAmount(qty, { allowThousandsDot: false });
    if (!Number.isFinite(quantity) || quantity <= 0) {
      setOrderError("Bitte eine gültige Stückzahl größer als 0 eingeben.");
      qtyInputRef.current?.focus();
      return;
    }

    if (!settlementAccount) {
      setOrderError("Kein Verrechnungskonto gefunden.");
      return;
    }

    const fee = 1.5;
    const gross = Math.round((quantity * orderTarget.holding.currentPrice + Number.EPSILON) * 100) / 100;
    const total =
      orderTarget.side === "buy"
        ? Math.round((gross + fee + Number.EPSILON) * 100) / 100
        : Math.round((Math.max(0, gross - fee) + Number.EPSILON) * 100) / 100;

    if (orderTarget.side === "buy" && settlementAccount.availableBalance + 0.0001 < total) {
      setOrderError(
        `Verfügbares Guthaben auf ${settlementAccount.name} (${formatCurrency(
          settlementAccount.availableBalance,
          privacyMode
        )}) reicht für ${formatCurrency(total)} nicht aus.`
      );
      qtyInputRef.current?.focus();
      return;
    }

    if (orderTarget.side === "sell" && orderTarget.holding.quantity + 0.0001 < quantity) {
      setOrderError(
        `Nicht genügend Stücke im Depot (verfügbar: ${orderTarget.holding.quantity
          .toFixed(2)
          .replace(".", ",")} Stk.).`
      );
      qtyInputRef.current?.focus();
      return;
    }

    setPendingOrder({
      holding: orderTarget.holding,
      side: orderTarget.side,
      quantity,
      accountId: settlementAccount.id,
      preview: {
        title: orderTarget.side === "buy" ? "Wertpapier-Kauforder" : "Wertpapier-Verkaufsorder",
        subtitle: `${orderTarget.holding.shortName} (${orderTarget.holding.isin})`,
        amount: total,
        details: [
          { label: "Wertpapier", value: orderTarget.holding.name },
          { label: "Stückzahl", value: `${quantity.toFixed(2).replace(".", ",")} Stk.` },
          { label: "Kurs", value: formatCurrency(orderTarget.holding.currentPrice) },
          { label: "Orderentgelt", value: "1,50 €" },
          { label: "Verrechnungskonto", value: settlementAccount.name },
        ],
      },
    });
  }

  async function handleConfirmOrderPasscode(passcode: string) {
    if (!pendingOrder) return;
    await api.placeDepotOrder(
      {
        holdingId: pendingOrder.holding.id,
        side: pendingOrder.side,
        quantity: pendingOrder.quantity,
        accountId: pendingOrder.accountId,
      },
      passcode
    );
    toast(
      `${pendingOrder.side === "buy" ? "Kauf" : "Verkauf"} über ${pendingOrder.quantity}x ${
        pendingOrder.holding.shortName
      } ausgeführt.`
    );
    setPendingOrder(null);
    setOrderTarget(null);
    setQty("1");
    refreshData();
  }

  if (loadError) {
    return (
      <div
        role="alert"
        className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300"
      >
        {loadError}
      </div>
    );
  }

  if (!depot) {
    return <div className="dkb-card p-8 text-center text-sm text-muted">Depot wird geladen …</div>;
  }

  const perfValues = depot.performance.map((p) => p.value);
  const minVal = Math.min(...perfValues) * 0.98;
  const maxVal = Math.max(...perfValues) * 1.01;
  const range = Math.max(1, maxVal - minVal);
  const svgPoints = depot.performance
    .map((p, i) => {
      const x = (i / Math.max(1, depot.performance.length - 1)) * 100;
      const y = 100 - ((p.value - minVal) / range) * 100;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");

  const parsedQty = parseLocaleAmount(qty, { allowThousandsDot: false });
  const safeQty = Number.isFinite(parsedQty) && parsedQty > 0 ? parsedQty : 0;

  return (
    <div className="space-y-6">
      {/* Portfolio Summary + Chart */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="dkb-card flex flex-col justify-between p-6 lg:col-span-5">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-muted dark:text-slate-400">
              Depotbestand
            </p>
            <p className="tabular-nums mt-2 text-4xl font-extrabold tracking-tight text-ink dark:text-white">
              {formatCurrency(depot.totalValue, privacyMode)}
            </p>
            <div className="mt-3 flex items-center gap-2 text-sm font-semibold">
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs ${
                  depot.totalGain >= 0
                    ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"
                    : "bg-red-50 text-red-700 dark:bg-red-500/15 dark:text-red-300"
                }`}
              >
                {depot.totalGain >= 0 ? (
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <ArrowDownRight className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                {formatCurrency(depot.totalGain, privacyMode)} ({formatPercent(depot.totalGainPct)})
              </span>
              <span className="text-xs font-normal text-muted dark:text-slate-400">seit Kauf</span>
            </div>
          </div>

          <div className="mt-6 grid grid-cols-2 gap-3 border-t border-line pt-4 text-xs dark:border-slate-800">
            <div>
              <span className="text-muted dark:text-slate-400">Einstandswert</span>
              <p className="tabular-nums mt-0.5 text-sm font-bold text-ink dark:text-white">
                {formatCurrency(depot.totalCost, privacyMode)}
              </p>
            </div>
            <div>
              <span className="text-muted dark:text-slate-400">Positionen</span>
              <p className="tabular-nums mt-0.5 text-sm font-bold text-ink dark:text-white">
                {depot.holdings.length} Wertpapiere
              </p>
            </div>
          </div>
        </div>

        <div className="dkb-card p-6 lg:col-span-7">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-lg font-bold text-ink dark:text-white">Wertentwicklung</h2>
              <p className="text-xs text-muted dark:text-slate-400">Letzte 6 Monate (simuliert)</p>
            </div>
            <TrendingUp className="h-5 w-5 text-dkb" aria-hidden="true" />
          </div>

          <div className="h-44 w-full">
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="h-36 w-full overflow-visible">
              <defs>
                <linearGradient id="depotFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#148dea" stopOpacity="0.28" />
                  <stop offset="100%" stopColor="#148dea" stopOpacity="0" />
                </linearGradient>
              </defs>
              <polygon points={`0,100 ${svgPoints} 100,100`} fill="url(#depotFill)" />
              <polyline
                points={svgPoints}
                fill="none"
                stroke="#148dea"
                strokeWidth="2.5"
                vectorEffect="non-scaling-stroke"
              />
            </svg>
            <div className="mt-2 flex justify-between text-[11px] font-medium text-muted dark:text-slate-400">
              {depot.performance.map((p) => (
                <span key={p.date}>{p.date}</span>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Holdings Table */}
      <div className="dkb-card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-6 py-4 dark:border-slate-800">
          <h2 className="text-lg font-bold text-ink dark:text-white">Wertpapierbestand</h2>
          {TRANSACTIONS_LOCKED ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
              <Lock className="h-3.5 w-3.5" aria-hidden="true" />
              Orders vorübergehend gesperrt
            </span>
          ) : null}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-line bg-canvas text-xs uppercase text-muted dark:border-slate-800 dark:bg-slate-900/40 dark:text-slate-400">
              <tr>
                <th className="px-6 py-3 font-semibold">Wertpapier</th>
                <th className="px-4 py-3 text-right font-semibold">Stück</th>
                <th className="px-4 py-3 text-right font-semibold">Kurs</th>
                <th className="px-4 py-3 text-right font-semibold">Marktwert</th>
                <th className="px-4 py-3 text-right font-semibold">Entwicklung</th>
                <th className="px-6 py-3 text-right font-semibold">Aktion</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line dark:divide-slate-800">
              {depot.holdings.map((h) => {
                const value = h.quantity * h.currentPrice;
                const cost = h.quantity * h.avgBuyPrice;
                const gainPct = cost > 0 ? ((value - cost) / cost) * 100 : 0;
                return (
                  <tr key={h.id} className="hover:bg-canvas/70 dark:hover:bg-slate-800/30">
                    <td className="px-6 py-4">
                      <p className="font-semibold text-ink dark:text-white">{h.shortName}</p>
                      <p className="text-xs text-muted dark:text-slate-400">
                        {h.isin} · {h.assetClass}
                        {h.savingsPlanMonthly ? ` · Sparplan ${h.savingsPlanMonthly} €/Mon.` : ""}
                      </p>
                    </td>
                    <td className="tabular-nums px-4 py-4 text-right font-medium text-ink dark:text-slate-200">
                      {h.quantity.toFixed(2).replace(".", ",")}
                    </td>
                    <td className="tabular-nums px-4 py-4 text-right text-muted dark:text-slate-300">
                      {formatCurrency(h.currentPrice)}
                    </td>
                    <td className="tabular-nums px-4 py-4 text-right font-bold text-ink dark:text-white">
                      {formatCurrency(value, privacyMode)}
                    </td>
                    <td
                      className={`tabular-nums px-4 py-4 text-right font-semibold ${
                        gainPct >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-red-500"
                      }`}
                    >
                      {formatPercent(gainPct)}
                    </td>
                    <td className="px-6 py-4 text-right">
                      <div className="inline-flex gap-1.5">
                        <button
                          type="button"
                          disabled={TRANSACTIONS_LOCKED}
                          onClick={() => openOrderModal(h, "buy")}
                          title={TRANSACTIONS_LOCKED ? TRANSACTIONS_LOCKED_MESSAGE : undefined}
                          className="rounded-lg bg-dkb-soft px-2.5 py-1.5 text-xs font-semibold text-dkb hover:bg-dkb hover:text-white disabled:cursor-not-allowed disabled:opacity-50 dark:bg-sky-500/15 dark:text-sky-300 cursor-pointer"
                        >
                          Kauf
                        </button>
                        <button
                          type="button"
                          disabled={TRANSACTIONS_LOCKED}
                          onClick={() => openOrderModal(h, "sell")}
                          title={TRANSACTIONS_LOCKED ? TRANSACTIONS_LOCKED_MESSAGE : undefined}
                          className="rounded-lg border border-line px-2.5 py-1.5 text-xs font-semibold text-muted hover:text-ink disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:text-slate-300 cursor-pointer"
                        >
                          Verkauf
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Native Order Modal */}
      <dialog
        ref={orderDialogRef}
        aria-labelledby="depot-order-heading"
        onCancel={(e) => {
          e.preventDefault();
          setOrderTarget(null);
        }}
        className="w-full max-w-md text-ink dark:text-white"
      >
        {orderTarget ? (
          <form
            method="post"
            onSubmit={submitOrder}
            className="dkb-card animate-fade-in w-full space-y-4 p-6"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h1 id="depot-order-heading" className="text-lg font-bold text-ink dark:text-white">
                  {orderTarget.side === "buy" ? "Wertpapier kaufen" : "Wertpapier verkaufen"}
                </h1>
                <p className="text-xs text-muted dark:text-slate-400">
                  {orderTarget.holding.name} ({orderTarget.holding.isin})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOrderTarget(null)}
                aria-label="Order-Dialog schließen"
                className="rounded-lg p-1.5 text-muted hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            {orderError ? (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{orderError}</span>
              </div>
            ) : null}

            <div>
              <label
                htmlFor="depot-settlement-account"
                className="mb-1 block text-sm font-semibold text-ink dark:text-slate-200"
              >
                Verrechnungskonto
              </label>
              <select
                id="depot-settlement-account"
                name="accountId"
                value={settlementAccountId}
                onChange={(e) => {
                  setSettlementAccountId(e.target.value);
                  if (orderError) setOrderError("");
                }}
                className="dkb-input"
              >
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} · {formatCurrency(a.availableBalance, privacyMode)} verfügbar
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="depot-order-qty"
                className="mb-1 block text-sm font-semibold text-ink dark:text-slate-200"
              >
                Stückzahl
              </label>
              <input
                ref={qtyInputRef}
                id="depot-order-qty"
                name="quantity"
                value={qty}
                onChange={(e) => {
                  setQty(e.target.value);
                  if (orderError) setOrderError("");
                }}
                inputMode="decimal"
                enterKeyHint="done"
                className="dkb-input tabular-nums text-lg font-semibold"
                required
              />
              {orderTarget.side === "sell" ? (
                <p className="mt-1 text-xs text-muted dark:text-slate-400">
                  Bestand: {orderTarget.holding.quantity.toFixed(2).replace(".", ",")} Stück
                </p>
              ) : null}
            </div>

            <div className="rounded-xl border border-line bg-canvas p-3 text-xs dark:border-slate-700 dark:bg-slate-900/50">
              <div className="flex justify-between">
                <span className="text-muted">Aktueller Kurs</span>
                <span className="tabular-nums font-semibold">
                  {formatCurrency(orderTarget.holding.currentPrice)}
                </span>
              </div>
              <div className="mt-1 flex justify-between">
                <span className="text-muted">Orderentgelt</span>
                <span className="tabular-nums font-semibold">1,50 €</span>
              </div>
              <div className="mt-2 flex justify-between border-t border-line pt-2 text-sm font-bold dark:border-slate-700">
                <span>Geschätzt</span>
                <span className="tabular-nums">
                  {formatCurrency(
                    safeQty > 0
                      ? Math.max(
                          0,
                          safeQty * orderTarget.holding.currentPrice +
                            (orderTarget.side === "buy" ? 1.5 : -1.5)
                        )
                      : 0
                  )}
                </span>
              </div>
            </div>

            <button
              type="submit"
              disabled={TRANSACTIONS_LOCKED}
              className="dkb-btn-primary h-11 w-full"
            >
              <Lock className="h-4 w-4" aria-hidden="true" />
              {TRANSACTIONS_LOCKED ? "Order gesperrt" : "Order ausführen"}
            </button>
          </form>
        ) : null}
      </dialog>

      <TransactionPasscodeModal
        open={Boolean(pendingOrder)}
        preview={pendingOrder?.preview ?? null}
        onConfirm={handleConfirmOrderPasscode}
        onCancel={() => setPendingOrder(null)}
      />
    </div>
  );
}
