import { useEffect, useState, type FormEvent } from "react";
import {
  ArrowLeftRight,
  CalendarClock,
  Pause,
  Play,
  Plus,
  Send,
  Trash2,
  Zap,
} from "lucide-react";
import type { Account, SavedRecipient, StandingOrder } from "@shared/types";
import { TwoFactorModal } from "@/components/TwoFactorModal";
import { useApp } from "@/context/AppContext";
import { api, type LoginChallengeResponse } from "@/lib/api";
import { formatCurrency, formatDateDe } from "@/lib/format";

type Tab = "sepa" | "instant" | "internal" | "standing";

export function TransfersPage() {
  const { privacyMode, dataVersion, refreshData, toast } = useApp();
  const [tab, setTab] = useState<Tab>("sepa");
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [recipients, setRecipients] = useState<SavedRecipient[]>([]);
  const [standingOrders, setStandingOrders] = useState<StandingOrder[]>([]);

  // Form state
  const [fromAccountId, setFromAccountId] = useState("");
  const [toAccountId, setToAccountId] = useState("");
  const [recipient, setRecipient] = useState("");
  const [iban, setIban] = useState("");
  const [amount, setAmount] = useState("");
  const [purpose, setPurpose] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [loadError, setLoadError] = useState("");

  // Standing order creation
  const [showSoForm, setShowSoForm] = useState(false);
  const [soRecipient, setSoRecipient] = useState("");
  const [soIban, setSoIban] = useState("");
  const [soAmount, setSoAmount] = useState("");
  const [soPurpose, setSoPurpose] = useState("");
  const [soDay, setSoDay] = useState("1");

  // 2FA challenge for >= 1000 EUR
  const [challenge, setChallenge] = useState<LoginChallengeResponse | null>(null);
  const [approving, setApproving] = useState(false);

  useEffect(() => {
    let active = true;
    setLoadError("");
    Promise.allSettled([api.accounts(), api.recipients(), api.standingOrders()])
      .then(([accountsResult, recipientsResult, ordersResult]) => {
        if (!active) return;
        const errors: string[] = [];
        if (accountsResult.status === "fulfilled") {
          const nextAccounts = accountsResult.value.accounts;
          const nextFromAccountId = nextAccounts.some((account) => account.id === fromAccountId)
            ? fromAccountId
            : nextAccounts[0]?.id ?? "";
          setAccounts(nextAccounts);
          setFromAccountId(nextFromAccountId);
          setToAccountId((current) =>
            nextAccounts.some((account) => account.id === current && account.id !== nextFromAccountId)
              ? current
              : nextAccounts.find((account) => account.id !== nextFromAccountId)?.id ?? ""
          );
        } else {
          errors.push(accountsResult.reason instanceof Error ? accountsResult.reason.message : "Konten konnten nicht geladen werden.");
        }
        if (recipientsResult.status === "fulfilled") setRecipients(recipientsResult.value.recipients);
        else errors.push(recipientsResult.reason instanceof Error ? recipientsResult.reason.message : "Empfänger konnten nicht geladen werden.");
        if (ordersResult.status === "fulfilled") setStandingOrders(ordersResult.value.standingOrders);
        else errors.push(ordersResult.reason instanceof Error ? ordersResult.reason.message : "Daueraufträge konnten nicht geladen werden.");
        setLoadError(errors.join(" "));
      })
      .catch((err: unknown) => {
        if (active) setLoadError(err instanceof Error ? err.message : "Überweisungsdaten konnten nicht geladen werden.");
      });
    return () => {
      active = false;
    };
  }, [dataVersion]);

  const fromAcc = accounts.find((a) => a.id === fromAccountId);

  async function handleTransferSubmit(e: FormEvent) {
    e.preventDefault();
    const numeric = Number(amount.replace(",", "."));
    if (!Number.isFinite(numeric) || numeric <= 0) {
      toast("Bitte einen gültigen Betrag größer als 0 € eingeben.", "error");
      return;
    }

    setSubmitting(true);
    try {
      const mode = tab === "instant" ? "instant" : tab === "internal" ? "internal" : "sepa";
      const res = await api.transfer({
        fromAccountId,
        mode,
        toAccountId: mode === "internal" ? toAccountId : undefined,
        recipient: mode !== "internal" ? recipient : undefined,
        iban: mode !== "internal" ? iban : undefined,
        amount: numeric,
        purpose: purpose || (mode === "internal" ? "Umbuchung" : "Überweisung"),
      });

      if (res.status === "requires_2fa") {
        setChallenge(res);
      } else {
        toast(res.message);
        setAmount("");
        setPurpose("");
        if (mode !== "internal") {
          setRecipient("");
          setIban("");
        }
        refreshData();
      }
    } catch (err) {
      toast(err instanceof Error ? err.message : "Überweisung fehlgeschlagen.", "error");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleApprove2fa(approve: boolean) {
    if (!challenge) return;
    setApproving(true);
    try {
      const res = await api.approve2fa(challenge.challengeId, approve);
      setChallenge(null);
      if (res.status === "completed") {
        toast(res.message);
        setAmount("");
        setPurpose("");
        setRecipient("");
        setIban("");
        refreshData();
      } else if (res.status === "rejected") {
        toast("Überweisung wurde abgelehnt.", "info");
      }
    } catch (err) {
      setChallenge(null);
      toast(err instanceof Error ? err.message : "Freigabe fehlgeschlagen.", "error");
    } finally {
      setApproving(false);
    }
  }

  async function handleCreateStandingOrder(e: FormEvent) {
    e.preventDefault();
    const numeric = Number(soAmount.replace(",", "."));
    try {
      await api.createStandingOrder({
        accountId: fromAccountId,
        recipient: soRecipient,
        iban: soIban,
        amount: numeric,
        purpose: soPurpose || "Dauerauftrag",
        interval: "monthly",
        executionDay: Number(soDay) || 1,
      });
      toast("Dauerauftrag angelegt.");
      setShowSoForm(false);
      setSoRecipient("");
      setSoIban("");
      setSoAmount("");
      setSoPurpose("");
      refreshData();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Dauerauftrag konnte nicht erstellt werden.", "error");
    }
  }

  async function toggleStandingOrder(so: StandingOrder) {
    try {
      await api.updateStandingOrder(so.id, {
        status: so.status === "active" ? "paused" : "active",
      });
      toast(so.status === "active" ? "Dauerauftrag pausiert." : "Dauerauftrag aktiviert.", "info");
      refreshData();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Änderung fehlgeschlagen.", "error");
    }
  }

  async function removeStandingOrder(id: string) {
    try {
      await api.deleteStandingOrder(id);
      toast("Dauerauftrag gelöscht.", "info");
      refreshData();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Löschen fehlgeschlagen.", "error");
    }
  }

  const tabs: { id: Tab; label: string; icon: typeof Send }[] = [
    { id: "sepa", label: "SEPA-Überweisung", icon: Send },
    { id: "instant", label: "Echtzeit", icon: Zap },
    { id: "internal", label: "Umbuchung", icon: ArrowLeftRight },
    { id: "standing", label: "Daueraufträge", icon: CalendarClock },
  ];

  return (
    <div className="space-y-6">
      {loadError ? (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">
          {loadError}
        </div>
      ) : null}

      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition cursor-pointer ${
                active
                  ? "bg-dkb text-white shadow-sm"
                  : "border border-line bg-white text-muted hover:bg-slate-50 hover:text-ink dark:border-slate-700 dark:bg-[#0d1f36] dark:text-slate-300 dark:hover:bg-slate-800"
              }`}
            >
              <Icon className="h-4 w-4" />
              {t.label}
            </button>
          );
        })}
      </div>

      {tab === "standing" ? (
        <div className="space-y-5">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-ink dark:text-white">Aktive & pausierte Daueraufträge</h2>
            <button
              type="button"
              onClick={() => setShowSoForm((s) => !s)}
              className="dkb-btn-primary !py-2 !text-sm"
            >
              <Plus className="h-4 w-4" />
              Neu anlegen
            </button>
          </div>

          {showSoForm ? (
            <form onSubmit={handleCreateStandingOrder} className="dkb-card grid gap-4 p-5 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-muted">Empfänger</label>
                <input
                  value={soRecipient}
                  onChange={(e) => setSoRecipient(e.target.value)}
                  required
                  placeholder="Name oder Firma"
                  className="dkb-input"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-muted">IBAN</label>
                <input
                  value={soIban}
                  onChange={(e) => setSoIban(e.target.value)}
                  required
                  placeholder="DE75 1001 0010 0045 8120 99"
                  className="dkb-input font-mono text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-muted">Betrag (EUR)</label>
                <input
                  value={soAmount}
                  onChange={(e) => setSoAmount(e.target.value)}
                  required
                  inputMode="decimal"
                  placeholder="100,00"
                  className="dkb-input tabular-nums"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-muted">Ausführungstag (Monat)</label>
                <input
                  type="number"
                  min={1}
                  max={28}
                  value={soDay}
                  onChange={(e) => setSoDay(e.target.value)}
                  className="dkb-input tabular-nums"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold text-muted">Verwendungszweck</label>
                <input
                  value={soPurpose}
                  onChange={(e) => setSoPurpose(e.target.value)}
                  placeholder="z. B. Miete, Sparrate"
                  className="dkb-input"
                />
              </div>
              <div className="flex justify-end gap-2 sm:col-span-2">
                <button
                  type="button"
                  onClick={() => setShowSoForm(false)}
                  className="dkb-btn-secondary"
                >
                  Abbrechen
                </button>
                <button type="submit" className="dkb-btn-primary">
                  Speichern
                </button>
              </div>
            </form>
          ) : null}

          <div className="grid gap-4 md:grid-cols-2">
            {standingOrders.map((so) => (
              <div key={so.id} className="dkb-card flex flex-col justify-between p-5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="font-bold text-ink dark:text-white">{so.recipient}</h3>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          so.status === "active"
                            ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300"
                            : "bg-slate-200 text-slate-600 dark:bg-slate-700 dark:text-slate-300"
                        }`}
                      >
                        {so.status === "active" ? "Aktiv" : "Pausiert"}
                      </span>
                    </div>
                    <p className="mt-0.5 font-mono text-xs text-muted dark:text-slate-400">
                      {so.iban}
                    </p>
                    <p className="mt-1.5 text-sm text-muted dark:text-slate-300">{so.purpose}</p>
                  </div>
                  <p className="tabular-nums text-lg font-extrabold text-ink dark:text-white">
                    {formatCurrency(so.amount, privacyMode)}
                  </p>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-line pt-3 text-xs dark:border-slate-800">
                  <span className="text-muted dark:text-slate-400">
                    Monatlich am {so.executionDay}. · Nächste: {formatDateDe(so.nextExecution)}
                  </span>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => void toggleStandingOrder(so)}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-line text-muted hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800 cursor-pointer"
                      title={so.status === "active" ? "Pausieren" : "Aktivieren"}
                    >
                      {so.status === "active" ? (
                        <Pause className="h-3.5 w-3.5" />
                      ) : (
                        <Play className="h-3.5 w-3.5" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => void removeStandingOrder(so.id)}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-line text-red-500 hover:bg-red-50 dark:border-slate-700 dark:hover:bg-red-500/10 cursor-pointer"
                      title="Löschen"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Transfer Form */}
          <form onSubmit={handleTransferSubmit} className="dkb-card space-y-5 p-6 lg:col-span-8">
            <div>
              <h2 className="text-lg font-bold text-ink dark:text-white">
                {tab === "instant"
                  ? "Echtzeit-Überweisung (in Sekunden)"
                  : tab === "internal"
                    ? "Interne Umbuchung"
                    : "SEPA-Überweisung"}
              </h2>
              <p className="mt-0.5 text-xs text-muted dark:text-slate-400">
                {tab === "internal"
                  ? "Gebührenfrei und sofort zwischen deinen eigenen Konten."
                  : "Aufträge ab 1.000,00 € erfordern eine simulierte DKB-App Freigabe (2FA)."}
              </p>
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-semibold text-ink dark:text-slate-200">
                Auftraggeberkonto
              </label>
              <select
                value={fromAccountId}
                onChange={(e) => {
                  const nextFrom = e.target.value;
                  setFromAccountId(nextFrom);
                  if (toAccountId === nextFrom) {
                    setToAccountId(accounts.find((account) => account.id !== nextFrom)?.id ?? "");
                  }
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

            {tab === "internal" ? (
              <div>
                <label className="mb-1.5 block text-sm font-semibold text-ink dark:text-slate-200">
                  Zielkonto
                </label>
                <select
                  value={toAccountId}
                  onChange={(e) => setToAccountId(e.target.value)}
                  className="dkb-input"
                >
                  {accounts
                    .filter((a) => a.id !== fromAccountId)
                    .map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name} · {a.iban.slice(-9)}
                      </option>
                    ))}
                </select>
              </div>
            ) : (
              <>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-sm font-semibold text-ink dark:text-slate-200">
                      Empfänger
                    </label>
                    <input
                      value={recipient}
                      onChange={(e) => setRecipient(e.target.value)}
                      placeholder="Vor- und Nachname / Firma"
                      className="dkb-input"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-sm font-semibold text-ink dark:text-slate-200">
                      IBAN
                    </label>
                    <input
                      value={iban}
                      onChange={(e) => setIban(e.target.value)}
                      placeholder="DE27 1007 7777 0209 2997 00"
                      className="dkb-input font-mono text-sm"
                    />
                  </div>
                </div>
              </>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-sm font-semibold text-ink dark:text-slate-200">
                  Betrag (EUR)
                </label>
                <input
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  inputMode="decimal"
                  placeholder="0,00"
                  className="dkb-input tabular-nums text-lg font-semibold"
                />
                {fromAcc ? (
                  <p className="mt-1 text-xs text-muted dark:text-slate-400">
                    Verfügbar: {formatCurrency(fromAcc.availableBalance, privacyMode)}
                  </p>
                ) : null}
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-semibold text-ink dark:text-slate-200">
                  Verwendungszweck
                </label>
                <input
                  value={purpose}
                  onChange={(e) => setPurpose(e.target.value)}
                  placeholder="z. B. Rechnung 2026-481"
                  className="dkb-input"
                />
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="submit"
                disabled={submitting || accounts.length === 0}
                className="dkb-btn-primary h-12 min-w-52"
              >
                {tab === "instant" ? (
                  <Zap className="h-4 w-4" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
                {submitting ? "Wird ausgeführt …" : "Auftrag ausführen"}
              </button>
            </div>
          </form>

          {/* Saved Recipients */}
          <aside className="dkb-card h-fit p-5 lg:col-span-4">
            <h3 className="text-sm font-bold text-ink dark:text-white">Gespeicherte Empfänger</h3>
            <p className="mt-0.5 text-xs text-muted dark:text-slate-400">
              Zum schnellen Übernehmen anklicken
            </p>
            <ul className="mt-4 space-y-2">
              {recipients.map((r) => (
                <li key={r.id}>
                  <button
                    type="button"
                    onClick={() => {
                      if (tab === "internal") setTab("sepa");
                      setRecipient(r.name);
                      setIban(r.iban);
                    }}
                    className="w-full rounded-xl border border-line p-3 text-left transition hover:border-dkb hover:bg-dkb-soft/50 dark:border-slate-700/70 dark:hover:bg-sky-500/10 cursor-pointer"
                  >
                    <p className="text-sm font-semibold text-ink dark:text-white">{r.name}</p>
                    <p className="mt-0.5 font-mono text-[11px] text-muted dark:text-slate-400">
                      {r.iban}
                    </p>
                    {r.note ? (
                      <span className="mt-1 inline-block rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-muted dark:bg-slate-800 dark:text-slate-400">
                        {r.note}
                      </span>
                    ) : null}
                  </button>
                </li>
              ))}
            </ul>
          </aside>
        </div>
      )}

      <TwoFactorModal
        open={Boolean(challenge)}
        summary={challenge?.summary ?? ""}
        verificationCode={challenge?.verificationCode ?? ""}
        expiresAt={challenge?.expiresAt ?? Date.now()}
        loading={approving}
        onApprove={() => void handleApprove2fa(true)}
        onReject={() => void handleApprove2fa(false)}
      />
    </div>
  );
}
