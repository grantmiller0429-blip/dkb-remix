import { useEffect, useState } from "react";
import {
  Eye,
  EyeOff,
  Globe,
  KeyRound,
  Lock,
  ShoppingCart,
  Snowflake,
  Unlock,
  Wifi,
} from "lucide-react";
import type { Card } from "@shared/types";
import { useApp } from "@/context/AppContext";
import { api } from "@/lib/api";
import { formatCurrency, formatDateDe } from "@/lib/format";

export function CardsPage() {
  const { privacyMode, dataVersion, refreshData, toast } = useApp();
  const [cards, setCards] = useState<Card[]>([]);
  const [selectedId, setSelectedId] = useState<string>("");
  const [showCvv, setShowCvv] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [loadingCards, setLoadingCards] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [reloadCount, setReloadCount] = useState(0);

  useEffect(() => {
    let active = true;
    setLoadingCards(true);
    setLoadError("");
    api
      .cards()
      .then((res) => {
        if (!active) return;
        setCards(res.cards);
        setSelectedId((prev) =>
          res.cards.some((item) => item.id === prev) ? prev : res.cards[0]?.id || ""
        );
      })
      .catch((err: unknown) => {
        if (active) {
          setLoadError(err instanceof Error ? err.message : "Karten konnten nicht geladen werden.");
        }
      })
      .finally(() => {
        if (active) setLoadingCards(false);
      });
    return () => {
      active = false;
    };
  }, [dataVersion, reloadCount]);

  const card = cards.find((c) => c.id === selectedId) ?? cards[0];

  async function patchCard(patch: Parameters<typeof api.updateCard>[1], msg: string) {
    if (!card) return;
    setUpdating(true);
    try {
      const res = await api.updateCard(card.id, patch);
      setCards((prev) => prev.map((c) => (c.id === res.card.id ? res.card : c)));
      toast(msg);
      refreshData();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Änderung fehlgeschlagen.", "error");
    } finally {
      setUpdating(false);
    }
  }

  if (!card && (loadingCards || loadError)) {
    return (
      <div className="dkb-card space-y-3 p-6 text-center">
        <p className="text-sm text-muted dark:text-slate-400" role={loadError ? "alert" : undefined}>
          {loadError || "Karten werden geladen …"}
        </p>
        {loadError ? (
          <button
            type="button"
            onClick={() => setReloadCount((count) => count + 1)}
            className="dkb-btn-secondary"
          >
            Erneut versuchen
          </button>
        ) : null}
      </div>
    );
  }

  if (!card) {
    return <div className="dkb-card p-6 text-center text-sm text-muted">Keine Karten verfügbar.</div>;
  }

  const frozen = card.status === "frozen";
  const spendPct = Math.min(100, Math.round((card.monthlySpent / card.monthlyLimit) * 100));

  return (
    <div className="space-y-6">
      {/* Card Selector Pills */}
      <div className="flex flex-wrap gap-2">
        {cards.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => {
              setSelectedId(c.id);
              setShowCvv(false);
            }}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition cursor-pointer ${
              c.id === card.id
                ? "bg-dkb text-white shadow-sm"
                : "border border-line bg-white text-muted hover:text-ink dark:border-slate-700 dark:bg-[#0d1f36] dark:text-slate-300"
            }`}
          >
            {c.label}
            {c.status === "frozen" ? <Snowflake className="h-3.5 w-3.5 text-sky-200" /> : null}
          </button>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Visual Card Render */}
        <div className="space-y-4 lg:col-span-5">
          <div
            className={`relative aspect-[1.586/1] w-full overflow-hidden rounded-3xl p-6 text-white shadow-2xl transition-all duration-300 ${
              frozen
                ? "bg-gradient-to-br from-slate-500 via-slate-600 to-slate-800 grayscale"
                : card.type === "Visa Debit"
                  ? "bg-gradient-to-br from-[#0a1d37] via-[#0e4a80] to-[#148dea]"
                  : "bg-gradient-to-br from-[#111827] via-[#1f2937] to-[#374151]"
            }`}
          >
            <div className="pointer-events-none absolute -top-12 -right-12 h-44 w-44 rounded-full bg-white/15 blur-2xl" />
            <div className="flex h-full flex-col justify-between">
              <div className="flex items-start justify-between">
                <div>
                  <span className="text-lg font-extrabold tracking-tight">DKB</span>
                  <span className="ml-2 text-xs font-medium text-white/75">{card.type}</span>
                </div>
                {frozen ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-white/20 px-2.5 py-1 text-[11px] font-bold backdrop-blur-sm">
                    <Snowflake className="h-3.5 w-3.5" /> Gesperrt
                  </span>
                ) : (
                  <Wifi className="h-5 w-5 rotate-90 text-white/80" />
                )}
              </div>

              <div className="my-auto">
                <div className="mb-3 h-8 w-11 rounded-md bg-gradient-to-br from-amber-200 to-amber-400/90 opacity-90 shadow-inner" />
                <p className="tabular-nums font-mono text-lg font-semibold tracking-widest sm:text-xl">
                  {card.maskedNumber}
                </p>
              </div>

              <div className="flex items-end justify-between text-xs">
                <div>
                  <span className="block text-[10px] uppercase tracking-wider text-white/60">
                    Karteninhaber
                  </span>
                  <span className="font-semibold tracking-wide">{card.holderName}</span>
                </div>
                <div className="text-center">
                  <span className="block text-[10px] uppercase tracking-wider text-white/60">
                    Gültig bis
                  </span>
                  <span className="tabular-nums font-mono font-semibold">{card.expiry}</span>
                </div>
                <div className="text-right">
                  <span className="block text-[10px] uppercase tracking-wider text-white/60">
                    CVV
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowCvv((s) => !s)}
                    className="inline-flex items-center gap-1 font-mono font-semibold hover:text-sky-200 cursor-pointer"
                  >
                    {showCvv ? card.cvv : "•••"}
                    {showCvv ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Monthly Usage Bar */}
          <div className="dkb-card p-5">
            <div className="flex items-center justify-between text-sm">
              <span className="font-semibold text-ink dark:text-white">Monatsumsatz</span>
              <span className="tabular-nums font-bold text-ink dark:text-white">
                {formatCurrency(card.monthlySpent, privacyMode)} /{" "}
                {formatCurrency(card.monthlyLimit, privacyMode)}
              </span>
            </div>
            <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
              <div
                style={{ width: `${spendPct}%` }}
                className="h-full rounded-full bg-dkb transition-all duration-300"
              />
            </div>
            <p className="mt-2 text-xs text-muted dark:text-slate-400">
              PIN zuletzt geändert: {formatDateDe(card.pinLastChanged)}
            </p>
          </div>
        </div>

        {/* Card Controls */}
        <div className="space-y-4 lg:col-span-7">
          {/* Freeze / Unfreeze Hero Action */}
          <div className="dkb-card flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center">
            <div className="flex items-center gap-3">
              <div
                className={`flex h-11 w-11 items-center justify-center rounded-2xl ${
                  frozen
                    ? "bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300"
                    : "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400"
                }`}
              >
                {frozen ? <Lock className="h-5 w-5" /> : <Unlock className="h-5 w-5" />}
              </div>
              <div>
                <h2 className="font-bold text-ink dark:text-white">
                  {frozen ? "Karte ist temporär gesperrt" : "Karte ist aktiv"}
                </h2>
                <p className="text-xs text-muted dark:text-slate-400">
                  Jederzeit sofort pausieren und wieder freigeben.
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={updating}
              onClick={() =>
                void patchCard(
                  { status: frozen ? "active" : "frozen" },
                  frozen ? "Karte wieder freigegeben." : "Karte temporär gesperrt."
                )
              }
              className={frozen ? "dkb-btn-primary" : "dkb-btn-secondary"}
            >
              {frozen ? "Freigeben" : "Karte sperren"}
            </button>
          </div>

          {/* Toggles */}
          <div className="dkb-card divide-y divide-line p-2 dark:divide-slate-800">
            {[
              {
                key: "onlinePayments" as const,
                icon: ShoppingCart,
                title: "Online-Zahlungen",
                desc: "Einkäufe im Internet und in Apps zulassen",
                value: card.onlinePayments,
              },
              {
                key: "foreignPayments" as const,
                icon: Globe,
                title: "Auslandseinsatz",
                desc: "Zahlungen und Abhebungen außerhalb Deutschlands",
                value: card.foreignPayments,
              },
              {
                key: "contactless" as const,
                icon: Wifi,
                title: "Kontaktlos bezahlen (NFC)",
                desc: "Schnelles Bezahlen per Karte oder Wallet",
                value: card.contactless,
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.key} className="flex items-center justify-between gap-4 p-4">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-canvas text-dkb dark:bg-slate-800 dark:text-sky-400">
                      <Icon className="h-5 w-5" />
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-ink dark:text-white">{item.title}</p>
                      <p className="text-xs text-muted dark:text-slate-400">{item.desc}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={item.value}
                    disabled={updating}
                    onClick={() =>
                      void patchCard(
                        { [item.key]: !item.value },
                        `${item.title} ${!item.value ? "aktiviert" : "deaktiviert"}.`
                      )
                    }
                    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                      item.value ? "bg-dkb" : "bg-slate-300 dark:bg-slate-700"
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                        item.value ? "translate-x-6" : "translate-x-1"
                      }`}
                    />
                  </button>
                </div>
              );
            })}
          </div>

          {/* Limits & PIN */}
          <div className="dkb-card space-y-5 p-5">
            <div>
              <div className="flex items-center justify-between text-sm">
                <label className="font-semibold text-ink dark:text-white">Tageslimit</label>
                <span className="tabular-nums font-bold text-dkb">
                  {formatCurrency(card.dailyLimit, privacyMode)}
                </span>
              </div>
              <input
                type="range"
                min={250}
                max={10000}
                step={250}
                value={card.dailyLimit}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setCards((prev) =>
                    prev.map((c) => (c.id === card.id ? { ...c, dailyLimit: val } : c))
                  );
                }}
                onMouseUp={(e) =>
                  void patchCard(
                    { dailyLimit: Number((e.target as HTMLInputElement).value) },
                    "Tageslimit gespeichert."
                  )
                }
                onTouchEnd={(e) =>
                  void patchCard(
                    { dailyLimit: Number((e.target as HTMLInputElement).value) },
                    "Tageslimit gespeichert."
                  )
                }
                className="mt-2 w-full accent-[#148dea]"
              />
            </div>

            <div className="flex items-center justify-between border-t border-line pt-4 dark:border-slate-800">
              <div className="flex items-center gap-3">
                <KeyRound className="h-5 w-5 text-muted" />
                <div>
                  <p className="text-sm font-semibold text-ink dark:text-white">Wunsch-PIN ändern</p>
                  <p className="text-xs text-muted dark:text-slate-400">
                    PIN-Aktualisierung für die Karte
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={updating}
                onClick={() => void patchCard({ resetPin: true }, "Wunsch-PIN aktualisiert.")}
                className="dkb-btn-secondary"
              >
                PIN ändern
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
