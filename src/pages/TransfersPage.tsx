import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  AlertCircle,
  ArrowLeftRight,
  CalendarClock,
  Lock,
  Pause,
  Play,
  Plus,
  Send,
  Trash2,
  Zap,
} from "lucide-react";
import type { Account, SavedRecipient, StandingOrder, TransferPayload } from "@shared/types";
import {
  TransactionPasscodeModal,
  type TransactionPreview,
} from "@/components/TransactionPasscodeModal";
import { useApp } from "@/context/AppContext";
import {
  api,
  formatIban,
  isValidIban,
  isValidStandingOrderIban,
  TRANSACTIONS_LOCKED,
  TRANSACTIONS_LOCKED_MESSAGE,
  TRANSFER_SCA_THRESHOLD,
} from "@/lib/api";
import {
  formatCurrency,
  formatDateDe,
  formatUserError,
  parseLocaleAmount,
} from "@/lib/format";

type Tab = "sepa" | "instant" | "internal" | "standing";

type PendingAction =
  | {
      kind: "transfer";
      payload: TransferPayload;
      preview: TransactionPreview;
    }
  | {
      kind: "standing_order";
      payload: {
        accountId: string;
        recipient: string;
        iban: string;
        amount: number;
        purpose: string;
        interval: StandingOrder["interval"];
        executionDay: number;
      };
      preview: TransactionPreview;
    };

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
  const [formError, setFormError] = useState("");
  const [loadError, setLoadError] = useState("");

  // Standing order creation
  const [showSoForm, setShowSoForm] = useState(false);
  const [soRecipient, setSoRecipient] = useState("");
  const [soIban, setSoIban] = useState("");
  const [soAmount, setSoAmount] = useState("");
  const [soPurpose, setSoPurpose] = useState("");
  const [soDay, setSoDay] = useState("1");
  const [soError, setSoError] = useState("");

  // Mandatory passcode confirmation before executing any transaction
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null);

  const recipientRef = useRef<HTMLInputElement>(null);
  const ibanRef = useRef<HTMLInputElement>(null);
  const amountRef = useRef<HTMLInputElement>(null);
  const toAccountRef = useRef<HTMLSelectElement>(null);
  const soRecipientRef = useRef<HTMLInputElement>(null);
  const soIbanRef = useRef<HTMLInputElement>(null);
  const soAmountRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let active = true;
    setLoadError("");
    Promise.allSettled([api.accounts(), api.recipients(), api.standingOrders()])
      .then(([accountsResult, recipientsResult, ordersResult]) => {
        if (!active) return;
        const errors: string[] = [];
        if (accountsResult.status === "fulfilled") {
          const nextAccounts = accountsResult.value.accounts;
          setAccounts(nextAccounts);
          setFromAccountId((currentFrom) => {
            const resolvedFrom = nextAccounts.some((account) => account.id === currentFrom)
              ? currentFrom
              : nextAccounts[0]?.id ?? "";
            setToAccountId((currentTo) =>
              nextAccounts.some((account) => account.id === currentTo && account.id !== resolvedFrom)
                ? currentTo
                : nextAccounts.find((account) => account.id !== resolvedFrom)?.id ?? ""
            );
            return resolvedFrom;
          });
        } else {
          errors.push(formatUserError(accountsResult.reason, "Konten konnten nicht geladen werden."));
        }
        if (recipientsResult.status === "fulfilled") {
          setRecipients(recipientsResult.value.recipients);
        } else {
          errors.push(
            formatUserError(recipientsResult.reason, "Empfänger konnten nicht geladen werden.")
          );
        }
        if (ordersResult.status === "fulfilled") {
          setStandingOrders(ordersResult.value.standingOrders);
        } else {
          errors.push(
            formatUserError(ordersResult.reason, "Daueraufträge konnten nicht geladen werden.")
          );
        }
        setLoadError(errors.join(" "));
      })
      .catch((err: unknown) => {
        if (active) {
          setLoadError(formatUserError(err, "Überweisungsdaten konnten nicht geladen werden."));
        }
      });
    return () => {
      active = false;
    };
  }, [dataVersion]);

  const fromAcc = accounts.find((a) => a.id === fromAccountId);
  const toAcc = accounts.find((a) => a.id === toAccountId);

  function handleTransferSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError("");
    if (TRANSACTIONS_LOCKED) {
      setFormError(TRANSACTIONS_LOCKED_MESSAGE);
      return;
    }

    const mode = tab === "instant" ? "instant" : tab === "internal" ? "internal" : "sepa";
    if (!fromAcc) {
      setFormError("Bitte ein gültiges Auftraggeberkonto auswählen.");
      return;
    }

    if (mode === "internal") {
      if (!toAcc || toAcc.id === fromAcc.id) {
        setFormError("Bitte ein anderes eigenes Zielkonto auswählen.");
        toAccountRef.current?.focus();
        return;
      }
    } else {
      if (!recipient.trim()) {
        setFormError("Bitte einen Empfänger eingeben.");
        recipientRef.current?.focus();
        return;
      }
      if (!isValidIban(iban)) {
        setFormError("Bitte eine gültige IBAN eingeben (z. B. DE27 1007 7777 0209 2997 00).");
        ibanRef.current?.focus();
        return;
      }
    }

    const numeric = parseLocaleAmount(amount);
    if (!Number.isFinite(numeric) || numeric <= 0) {
      setFormError("Bitte einen gültigen Betrag größer als 0,00 € eingeben.");
      amountRef.current?.focus();
      return;
    }
    if (fromAcc.availableBalance + 0.0001 < numeric) {
      setFormError(
        `Das verfügbare Guthaben (${formatCurrency(fromAcc.availableBalance, privacyMode)}) reicht für diesen Auftrag nicht aus.`
      );
      amountRef.current?.focus();
      return;
    }

    const cleanPurpose = purpose.trim() || (mode === "internal" ? "Umbuchung" : "Überweisung");
    const formattedIban = mode !== "internal" ? formatIban(iban) : undefined;
    const payload: TransferPayload = {
      fromAccountId: fromAcc.id,
      mode,
      toAccountId: mode === "internal" ? toAcc?.id : undefined,
      recipient: mode !== "internal" ? recipient.trim() : undefined,
      iban: formattedIban,
      amount: numeric,
      purpose: cleanPurpose,
    };

    const modeLabel =
      mode === "instant"
        ? "Echtzeit-Überweisung"
        : mode === "internal"
          ? "Interne Umbuchung"
          : "SEPA-Überweisung";

    const details =
      mode === "internal"
        ? [
            { label: "Von Konto", value: fromAcc.name },
            { label: "Auf Konto", value: toAcc?.name ?? "" },
            { label: "Verwendungszweck", value: cleanPurpose },
          ]
        : [
            { label: "Auftraggeber", value: fromAcc.name },
            { label: "Empfänger", value: recipient.trim() },
            { label: "IBAN", value: formattedIban ?? "", mono: true },
            { label: "Verwendungszweck", value: cleanPurpose },
          ];

    setPendingAction({
      kind: "transfer",
      payload,
      preview: {
        title: modeLabel,
        subtitle:
          mode === "instant" ? "Sofortige Ausführung in Sekunden" : undefined,
        amount: numeric,
        details,
        scaCode:
          numeric >= TRANSFER_SCA_THRESHOLD
            ? String(Math.floor(10 + Math.random() * 89))
            : undefined,
      },
    });
  }

  function handleCreateStandingOrder(e: FormEvent) {
    e.preventDefault();
    setSoError("");
    if (TRANSACTIONS_LOCKED) {
      setSoError(TRANSACTIONS_LOCKED_MESSAGE);
      return;
    }

    if (!fromAcc) {
      setSoError("Kein Auftraggeberkonto verfügbar.");
      return;
    }
    if (!soRecipient.trim()) {
      setSoError("Bitte einen Empfänger eingeben.");
      soRecipientRef.current?.focus();
      return;
    }
    if (!isValidStandingOrderIban(soIban)) {
      setSoError("Bitte eine gültige IBAN (mindestens 15 Zeichen) eingeben.");
      soIbanRef.current?.focus();
      return;
    }
    const numeric = parseLocaleAmount(soAmount);
    if (!Number.isFinite(numeric) || numeric <= 0) {
      setSoError("Bitte einen gültigen Betrag größer als 0,00 € eingeben.");
      soAmountRef.current?.focus();
      return;
    }

    const day = Math.min(28, Math.max(1, Math.round(Number(soDay) || 1)));
    const cleanPurpose = soPurpose.trim() || "Dauerauftrag";
    const formattedIban = formatIban(soIban);

    setPendingAction({
      kind: "standing_order",
      payload: {
        accountId: fromAcc.id,
        recipient: soRecipient.trim(),
        iban: formattedIban,
        amount: numeric,
        purpose: cleanPurpose,
        interval: "monthly",
        executionDay: day,
      },
      preview: {
        title: "Neuer Dauerauftrag",
        subtitle: `Monatlich am ${day}. eines Monats`,
        amount: numeric,
        details: [
          { label: "Auftraggeber", value: fromAcc.name },
          { label: "Empfänger", value: soRecipient.trim() },
          { label: "IBAN", value: formattedIban, mono: true },
          { label: "Verwendungszweck", value: cleanPurpose },
        ],
      },
    });
  }

  async function handlePasscodeConfirm(passcode: string) {
    if (!pendingAction) return;

    if (pendingAction.kind === "transfer") {
      const res = await api.transfer(pendingAction.payload, passcode);
      setPendingAction(null);
      toast(res.message);
      setAmount("");
      setPurpose("");
      if (pendingAction.payload.mode !== "internal") {
        setRecipient("");
        setIban("");
      }
      refreshData();
      return;
    }

    await api.createStandingOrder(pendingAction.payload, passcode);
    setPendingAction(null);
    toast("Dauerauftrag erfolgreich angelegt.");
    setShowSoForm(false);
    setSoRecipient("");
    setSoIban("");
    setSoAmount("");
    setSoPurpose("");
    refreshData();
  }

  async function toggleStandingOrder(so: StandingOrder) {
    try {
      await api.updateStandingOrder(so.id, {
        status: so.status === "active" ? "paused" : "active",
      });
      toast(so.status === "active" ? "Dauerauftrag pausiert." : "Dauerauftrag aktiviert.", "info");
      refreshData();
    } catch (err) {
      toast(formatUserError(err, "Änderung fehlgeschlagen."), "error");
    }
  }

  async function removeStandingOrder(id: string) {
    try {
      await api.deleteStandingOrder(id);
      toast("Dauerauftrag gelöscht.", "info");
      refreshData();
    } catch (err) {
      toast(formatUserError(err, "Löschen fehlgeschlagen."), "error");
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
      {TRANSACTIONS_LOCKED ? (
        <div
          role="status"
          className="flex items-start gap-3 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3.5 text-sm text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200"
        >
          <Lock className="mt-0.5 h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
          <div>
            <p className="font-bold">Überweisungen & Transaktionen vorübergehend gesperrt</p>
            <p className="mt-0.5 text-xs leading-5 text-amber-800/90 dark:text-amber-200/80">
              {TRANSACTIONS_LOCKED_MESSAGE}
            </p>
          </div>
        </div>
      ) : null}

      {loadError ? (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300"
        >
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
              onClick={() => {
                setTab(t.id);
                setFormError("");
              }}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition cursor-pointer ${
                active
                  ? "bg-dkb text-white shadow-sm"
                  : "border border-line bg-white text-muted hover:bg-slate-50 hover:text-ink dark:border-slate-700 dark:bg-[#0d1f36] dark:text-slate-300 dark:hover:bg-slate-800"
              }`}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              {t.label}
            </button>
          );
        })}
      </div>

      {tab === "standing" ? (
        <div className="space-y-5">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-ink dark:text-white">
              Aktive & pausierte Daueraufträge
            </h2>
            <button
              type="button"
              disabled={TRANSACTIONS_LOCKED}
              onClick={() => {
                setShowSoForm((s) => !s);
                setSoError("");
              }}
              className="dkb-btn-primary !py-2 !text-sm"
            >
              {TRANSACTIONS_LOCKED ? (
                <>
                  <Lock className="h-4 w-4" aria-hidden="true" />
                  Gesperrt
                </>
              ) : (
                <>
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Neu anlegen
                </>
              )}
            </button>
          </div>

          {showSoForm ? (
            <form
              method="post"
              onSubmit={handleCreateStandingOrder}
              className="dkb-card grid gap-4 p-5 sm:grid-cols-2"
            >
              {soError ? (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300 sm:col-span-2"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{soError}</span>
                </div>
              ) : null}

              <div>
                <label htmlFor="so-recipient" className="mb-1 block text-xs font-semibold text-muted">
                  Empfänger
                </label>
                <input
                  ref={soRecipientRef}
                  id="so-recipient"
                  name="soRecipient"
                  value={soRecipient}
                  onChange={(e) => {
                    setSoRecipient(e.target.value);
                    if (soError) setSoError("");
                  }}
                  required
                  placeholder="Name oder Firma"
                  className="dkb-input"
                />
              </div>
              <div>
                <label htmlFor="so-iban" className="mb-1 block text-xs font-semibold text-muted">
                  IBAN
                </label>
                <input
                  ref={soIbanRef}
                  id="so-iban"
                  name="soIban"
                  value={soIban}
                  onChange={(e) => {
                    setSoIban(e.target.value);
                    if (soError) setSoError("");
                  }}
                  required
                  spellCheck={false}
                  autoCapitalize="characters"
                  autoCorrect="off"
                  placeholder="DE27 1001 0010 0045 8120 99"
                  className="dkb-input font-mono text-sm"
                />
              </div>
              <div>
                <label htmlFor="so-amount" className="mb-1 block text-xs font-semibold text-muted">
                  Betrag (EUR)
                </label>
                <input
                  ref={soAmountRef}
                  id="so-amount"
                  name="soAmount"
                  value={soAmount}
                  onChange={(e) => {
                    setSoAmount(e.target.value);
                    if (soError) setSoError("");
                  }}
                  required
                  inputMode="decimal"
                  placeholder="100,00"
                  className="dkb-input tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="so-day" className="mb-1 block text-xs font-semibold text-muted">
                  Ausführungstag (Monat)
                </label>
                <input
                  id="so-day"
                  name="soDay"
                  type="number"
                  min={1}
                  max={28}
                  value={soDay}
                  onChange={(e) => setSoDay(e.target.value)}
                  className="dkb-input tabular-nums"
                />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="so-purpose" className="mb-1 block text-xs font-semibold text-muted">
                  Verwendungszweck
                </label>
                <input
                  id="so-purpose"
                  name="soPurpose"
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
                <button type="submit" disabled={TRANSACTIONS_LOCKED} className="dkb-btn-primary">
                  <Lock className="h-4 w-4" aria-hidden="true" />
                  {TRANSACTIONS_LOCKED ? "Gesperrt" : "Mit Passcode anlegen"}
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
                        <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <Play className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => void removeStandingOrder(so.id)}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-line text-red-500 hover:bg-red-50 dark:border-slate-700 dark:hover:bg-red-500/10 cursor-pointer"
                      title="Löschen"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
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
          <form
            method="post"
            onSubmit={handleTransferSubmit}
            className="dkb-card space-y-5 p-6 lg:col-span-8"
          >
            <div>
              <h2 className="text-lg font-bold text-ink dark:text-white">
                {tab === "instant"
                  ? "Echtzeit-Überweisung (in Sekunden)"
                  : tab === "internal"
                    ? "Interne Umbuchung"
                    : "SEPA-Überweisung"}
              </h2>
              <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted dark:text-slate-400">
                <Lock className="h-3.5 w-3.5 shrink-0 text-dkb" aria-hidden="true" />
                <span>
                  {tab === "internal"
                    ? "Gebührenfrei zwischen deinen eigenen Konten · geschützt durch Transaktions-Passcode."
                    : "Jeder Auftrag wird vor Ausführung mit deinem Transaktions-Passcode bestätigt."}
                </span>
              </p>
            </div>

            {formError ? (
              <div
                id="transfer-form-error"
                role="alert"
                className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{formError}</span>
              </div>
            ) : null}

            <div>
              <label
                htmlFor="transfer-from"
                className="mb-1.5 block text-sm font-semibold text-ink dark:text-slate-200"
              >
                Auftraggeberkonto
              </label>
              <select
                id="transfer-from"
                name="fromAccountId"
                value={fromAccountId}
                onChange={(e) => {
                  const nextFrom = e.target.value;
                  setFromAccountId(nextFrom);
                  if (toAccountId === nextFrom) {
                    setToAccountId(accounts.find((account) => account.id !== nextFrom)?.id ?? "");
                  }
                  if (formError) setFormError("");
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
                <label
                  htmlFor="transfer-to"
                  className="mb-1.5 block text-sm font-semibold text-ink dark:text-slate-200"
                >
                  Zielkonto
                </label>
                <select
                  ref={toAccountRef}
                  id="transfer-to"
                  name="toAccountId"
                  value={toAccountId}
                  onChange={(e) => {
                    setToAccountId(e.target.value);
                    if (formError) setFormError("");
                  }}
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
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="transfer-recipient"
                    className="mb-1.5 block text-sm font-semibold text-ink dark:text-slate-200"
                  >
                    Empfänger
                  </label>
                  <input
                    ref={recipientRef}
                    id="transfer-recipient"
                    name="recipient"
                    value={recipient}
                    onChange={(e) => {
                      setRecipient(e.target.value);
                      if (formError) setFormError("");
                    }}
                    placeholder="Vor- und Nachname / Firma"
                    enterKeyHint="next"
                    aria-invalid={Boolean(formError && !recipient.trim())}
                    className="dkb-input"
                    required
                  />
                </div>
                <div>
                  <label
                    htmlFor="transfer-iban"
                    className="mb-1.5 block text-sm font-semibold text-ink dark:text-slate-200"
                  >
                    IBAN
                  </label>
                  <input
                    ref={ibanRef}
                    id="transfer-iban"
                    name="iban"
                    value={iban}
                    onChange={(e) => {
                      setIban(e.target.value);
                      if (formError) setFormError("");
                    }}
                    spellCheck={false}
                    autoCapitalize="characters"
                    autoCorrect="off"
                    enterKeyHint="next"
                    placeholder="DE27 1007 7777 0209 2997 00"
                    aria-invalid={Boolean(formError && !isValidIban(iban))}
                    className="dkb-input font-mono text-sm"
                    required
                  />
                </div>
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="transfer-amount"
                  className="mb-1.5 block text-sm font-semibold text-ink dark:text-slate-200"
                >
                  Betrag (EUR)
                </label>
                <input
                  ref={amountRef}
                  id="transfer-amount"
                  name="amount"
                  value={amount}
                  onChange={(e) => {
                    setAmount(e.target.value);
                    if (formError) setFormError("");
                  }}
                  inputMode="decimal"
                  enterKeyHint="next"
                  placeholder="0,00"
                  aria-invalid={Boolean(formError && !(parseLocaleAmount(amount) > 0))}
                  className="dkb-input tabular-nums text-lg font-semibold"
                  required
                />
                {fromAcc ? (
                  <p className="mt-1 text-xs text-muted dark:text-slate-400">
                    Verfügbar: {formatCurrency(fromAcc.availableBalance, privacyMode)}
                  </p>
                ) : null}
              </div>
              <div>
                <label
                  htmlFor="transfer-purpose"
                  className="mb-1.5 block text-sm font-semibold text-ink dark:text-slate-200"
                >
                  Verwendungszweck
                </label>
                <input
                  id="transfer-purpose"
                  name="purpose"
                  value={purpose}
                  onChange={(e) => setPurpose(e.target.value)}
                  enterKeyHint="done"
                  placeholder="z. B. Rechnung 2026-481"
                  className="dkb-input"
                />
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="submit"
                disabled={TRANSACTIONS_LOCKED || accounts.length === 0}
                title={TRANSACTIONS_LOCKED ? TRANSACTIONS_LOCKED_MESSAGE : undefined}
                className="dkb-btn-primary h-12 min-w-52"
              >
                {TRANSACTIONS_LOCKED ? (
                  <>
                    <Lock className="h-4 w-4" aria-hidden="true" />
                    Überweisung gesperrt
                  </>
                ) : (
                  <>
                    {tab === "instant" ? (
                      <Zap className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Send className="h-4 w-4" aria-hidden="true" />
                    )}
                    Auftrag ausführen
                  </>
                )}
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
                      setFormError("");
                    }}
                    className="w-full rounded-xl border border-line p-3 text-left transition hover:border-dkb hover:bg-dkb-soft/50 dark:border-slate-700/70 dark:hover:bg-sky-500/10 cursor-pointer"
                  >
                    <p className="text-sm font-semibold text-ink dark:text-white">{r.name}</p>
                    <p className="mt-0.5 font-mono text-[11px] text-muted dark:text-slate-400">
                      {r.iban}
                    </p>
                    <p className="mt-0.5 font-mono text-[10px] text-muted/80 dark:text-slate-500">
                      BIC: {r.bic}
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

      <TransactionPasscodeModal
        open={Boolean(pendingAction)}
        preview={pendingAction?.preview ?? null}
        onConfirm={handlePasscodeConfirm}
        onCancel={() => setPendingAction(null)}
      />
    </div>
  );
}
