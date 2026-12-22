import { useEffect, useState } from "react";
import { ArrowDownLeft, ArrowUpRight, PiggyBank } from "lucide-react";
import type { AnalyticsResponse } from "@shared/types";
import { useApp } from "@/context/AppContext";
import { api } from "@/lib/api";
import { CATEGORY_COLORS, CATEGORY_LABELS, formatCurrency } from "@/lib/format";

export function AnalyticsPage() {
  const { privacyMode, dataVersion } = useApp();
  const [data, setData] = useState<AnalyticsResponse | null>(null);

  useEffect(() => {
    api.analytics().then(setData).catch(() => {});
  }, [dataVersion]);

  if (!data) {
    return <div className="dkb-card p-8 text-center text-sm text-muted">Analysen werden geladen …</div>;
  }

  const maxMonthly = Math.max(...data.monthly.flatMap((m) => [m.income, m.expenses]), 1000);

  return (
    <div className="space-y-6">
      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="dkb-card p-5">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase text-muted dark:text-slate-400">
            <ArrowDownLeft className="h-4 w-4 text-emerald-500" />
            Einnahmen (Dez.)
          </div>
          <p className="tabular-nums mt-2 text-2xl font-extrabold text-emerald-600 dark:text-emerald-400">
            {formatCurrency(data.totalIncome, privacyMode)}
          </p>
        </div>
        <div className="dkb-card p-5">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase text-muted dark:text-slate-400">
            <ArrowUpRight className="h-4 w-4 text-dkb" />
            Ausgaben (Dez.)
          </div>
          <p className="tabular-nums mt-2 text-2xl font-extrabold text-ink dark:text-white">
            {formatCurrency(data.totalExpenses, privacyMode)}
          </p>
        </div>
        <div className="dkb-card p-5">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase text-muted dark:text-slate-400">
            <PiggyBank className="h-4 w-4 text-sky-500" />
            Sparquote
          </div>
          <p className="tabular-nums mt-2 text-2xl font-extrabold text-ink dark:text-white">
            {data.savingsRate.toFixed(1).replace(".", ",")} %
          </p>
          <p className="mt-0.5 text-xs text-muted dark:text-slate-400">
            Überschuss: {formatCurrency(data.netSavings, privacyMode)}
          </p>
        </div>
      </div>

      {/* Charts Grid */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Monthly Bar Chart */}
        <section className="dkb-card p-6 lg:col-span-7">
          <h2 className="text-lg font-bold text-ink dark:text-white">Monatsvergleich</h2>
          <p className="text-xs text-muted dark:text-slate-400">
            Einnahmen und Ausgaben der letzten 6 Monate
          </p>

          <div className="mt-6 flex h-56 items-end justify-between gap-3">
            {data.monthly.map((m) => {
              const incH = Math.max(8, Math.round((m.income / maxMonthly) * 100));
              const expH = Math.max(8, Math.round((m.expenses / maxMonthly) * 100));
              return (
                <div key={m.month} className="flex flex-1 flex-col items-center gap-2">
                  <div className="flex h-48 w-full items-end justify-center gap-1.5">
                    <div
                      style={{ height: `${incH}%` }}
                      title={`Einnahmen ${m.month}: ${formatCurrency(m.income)}`}
                      className="w-4 rounded-t-lg bg-emerald-500 transition-all sm:w-5"
                    />
                    <div
                      style={{ height: `${expH}%` }}
                      title={`Ausgaben ${m.month}: ${formatCurrency(m.expenses)}`}
                      className="w-4 rounded-t-lg bg-dkb transition-all sm:w-5"
                    />
                  </div>
                  <span className="text-xs font-semibold text-muted dark:text-slate-400">
                    {m.month}
                  </span>
                </div>
              );
            })}
          </div>
        </section>

        {/* Category Breakdown */}
        <section className="dkb-card p-6 lg:col-span-5">
          <h2 className="text-lg font-bold text-ink dark:text-white">Ausgaben nach Kategorie</h2>
          <p className="text-xs text-muted dark:text-slate-400">Ohne interne Umbuchungen</p>

          <ul className="mt-5 space-y-4">
            {data.categories.map((c) => (
              <li key={c.category}>
                <div className="flex items-center justify-between text-sm">
                  <span className="flex items-center gap-2 font-medium text-ink dark:text-slate-200">
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: CATEGORY_COLORS[c.category] }}
                    />
                    {CATEGORY_LABELS[c.category]}
                  </span>
                  <span className="tabular-nums font-bold text-ink dark:text-white">
                    {formatCurrency(c.amount, privacyMode)}
                  </span>
                </div>
                <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                  <div
                    style={{
                      width: `${Math.max(3, c.percentage)}%`,
                      backgroundColor: CATEGORY_COLORS[c.category],
                    }}
                    className="h-full rounded-full"
                  />
                </div>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
