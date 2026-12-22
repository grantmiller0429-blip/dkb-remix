import { useEffect, useState, type FormEvent } from "react";
import { ArrowDownRight, ArrowUpRight, TrendingUp, X } from "lucide-react";
import type { DepotHolding, DepotResponse } from "@shared/types";
import { useApp } from "@/context/AppContext";
import { api } from "@/lib/api";
import { formatCurrency, formatPercent } from "@/lib/format";

export function DepotPage() {
  const { privacyMode, dataVersion, refreshData, toast } = useApp();
  const [depot, setDepot] = useState<DepotResponse | null>(null);
  const [orderTarget, setOrderTarget] = useState<{
    holding: DepotHolding;
    side: "buy" | "sell";
  } | null>(null);
  const [qty, setQty] = useState("1");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    api.depot().then(setDepot).catch(() => {});
  }, [dataVersion]);

  async function submitOrder(e: FormEvent) {
    e.preventDefault();
    if (!orderTarget) return;
    const quantity = Number(qty.replace(",", "."));
    if (!Number.isFinite(quantity) || quantity <= 0) {
      toast("Bitte gültige Stückzahl eingeben.", "error");
      return;
    }
    setSubmitting(true);
    try {
      await api.placeDepotOrder({
        holdingId: orderTarget.holding.id,
        side: orderTarget.side,
        quantity,
        accountId: "acc-giro",
      });
      toast(
        `${orderTarget.side === "buy" ? "Kauf" : "Verkauf"} über ${quantity}x ${orderTarget.holding.shortName} ausgeführt.`
      );
      setOrderTarget(null);
      setQty("1");
      refreshData();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Order fehlgeschlagen.", "error");
    } finally {
      setSubmitting(false);
    }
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

  return (
    <div className="space-y-6">
      {/* Portfolio Summary + Chart */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="dkb-card flex flex-col justify-between p-6 lg:col-span-5">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-muted dark:text-slate-400">
              Depotbestand (Demo)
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
                  <ArrowUpRight className="h-3.5 w-3.5" />
                ) : (
                  <ArrowDownRight className="h-3.5 w-3.5" />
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
            <TrendingUp className="h-5 w-5 text-dkb" />
          </div>

          <div className="h-44 w-full">
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="h-36 w-full overflow-visible">
              <defs>
                <linearGradient id="depotFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#148dea" stopOpacity="0.28" />
                  <stop offset="100%" stopColor="#148dea" stopOpacity="0" />
                </linearGradient>
              </defs>
              <polygon
                points={`0,100 ${svgPoints} 100,100`}
                fill="url(#depotFill)"
              />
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
        <div className="border-b border-line px-6 py-4 dark:border-slate-800">
          <h2 className="text-lg font-bold text-ink dark:text-white">Wertpapierbestand</h2>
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
                          onClick={() => setOrderTarget({ holding: h, side: "buy" })}
                          className="rounded-lg bg-dkb-soft px-2.5 py-1.5 text-xs font-semibold text-dkb hover:bg-dkb hover:text-white dark:bg-sky-500/15 dark:text-sky-300 cursor-pointer"
                        >
                          Kauf
                        </button>
                        <button
                          type="button"
                          onClick={() => setOrderTarget({ holding: h, side: "sell" })}
                          className="rounded-lg border border-line px-2.5 py-1.5 text-xs font-semibold text-muted hover:text-ink dark:border-slate-700 dark:text-slate-300 cursor-pointer"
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

      {/* Order Modal */}
      {orderTarget ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
          onClick={() => setOrderTarget(null)}
        >
          <form
            onSubmit={submitOrder}
            onClick={(e) => e.stopPropagation()}
            className="dkb-card animate-fade-in w-full max-w-md space-y-4 p-6"
          >
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-lg font-bold text-ink dark:text-white">
                  {orderTarget.side === "buy" ? "Wertpapier kaufen" : "Wertpapier verkaufen"}
                </h3>
                <p className="text-xs text-muted dark:text-slate-400">
                  {orderTarget.holding.name} ({orderTarget.holding.isin})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOrderTarget(null)}
                className="rounded-lg p-1 text-muted hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div>
              <label className="mb-1 block text-sm font-semibold text-ink dark:text-slate-200">
                Stückzahl
              </label>
              <input
                value={qty}
                onChange={(e) => setQty(e.target.value)}
                inputMode="decimal"
                className="dkb-input tabular-nums text-lg font-semibold"
              />
            </div>

            <div className="rounded-xl border border-line bg-canvas p-3 text-xs dark:border-slate-700 dark:bg-slate-900/50">
              <div className="flex justify-between">
                <span className="text-muted">Aktueller Kurs</span>
                <span className="tabular-nums font-semibold">
                  {formatCurrency(orderTarget.holding.currentPrice)}
                </span>
              </div>
              <div className="mt-1 flex justify-between">
                <span className="text-muted">Demo-Orderentgelt</span>
                <span className="tabular-nums font-semibold">1,50 €</span>
              </div>
              <div className="mt-2 flex justify-between border-t border-line pt-2 text-sm font-bold dark:border-slate-700">
                <span>Geschätzt</span>
                <span className="tabular-nums">
                  {formatCurrency(
                    Math.max(
                      0,
                      (Number(qty.replace(",", ".")) || 0) * orderTarget.holding.currentPrice +
                        (orderTarget.side === "buy" ? 1.5 : -1.5)
                    )
                  )}
                </span>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="dkb-btn-primary h-11 w-full"
            >
              {submitting ? "Wird ausgeführt …" : "Demo-Order ausführen"}
            </button>
          </form>
        </div>
      ) : null}
    </div>
  );
}
