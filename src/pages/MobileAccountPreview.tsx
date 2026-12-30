import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Check,
  Copy,
  CreditCard,
  Eye,
  EyeOff,
  Globe,
  Link2,
  ListOrdered,
  Lock,
  LogOut,
  Monitor,
  Moon,
  PiggyBank,
  RefreshCw,
  Search,
  Share2,
  ShieldCheck,
  Snowflake,
  Sun,
  TrendingUp,
  Unlock,
  User,
  Wallet,
  Wifi,
  X,
} from "lucide-react";
import type {
  Account,
  AccountsSummaryResponse,
  Card,
  Transaction,
  TransferPayload,
} from "@shared/types";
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
  parseLocaleAmount,
} from "@/lib/format";

type MobileTab = "accounts" | "cards" | "activity" | "profile";

const ACCOUNT_GRADIENTS: Record<Account["color"], string> = {
  sky: "from-[#148dea] via-[#107ad0] to-[#0b5fa6]",
  teal: "from-[#0d9488] via-[#0f766e] to-[#115e59]",
  navy: "from-[#0f294a] via-[#153761] to-[#1d4d85]",
  slate: "from-[#334155] via-[#263244] to-[#1e293b]",
};

export function MobileAccountPreview({
  onExitStandalone,
}: {
  onExitStandalone: () => void;
}) {
  const {
    user,
    darkMode,
    privacyMode,
    dataVersion,
    refreshData,
    toggleDarkMode,
    togglePrivacyMode,
    logout,
    toast,
  } = useApp();

  const [tab, setTab] = useState<MobileTab>("accounts");
  const [summary, setSummary] = useState<AccountsSummaryResponse | null>(null);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [cards, setCards] = useState<Card[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [selectedAccountId, setSelectedAccountId] = useState<string>("");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [selectedTx, setSelectedTx] = useState<Transaction | null>(null);
  const [ibanModalAcc, setIbanModalAcc] = useState<Account | null>(null);
  const [activitySearch, setActivitySearch] = useState("");
  const [activityFilterAcc, setActivityFilterAcc] = useState<string>("all");
  const [updatingCardId, setUpdatingCardId] = useState<string | null>(null);

  // Quick transfer bottom sheet
  const [showTransferSheet, setShowTransferSheet] = useState(false);
  const [qtFrom, setQtFrom] = useState("");
  const [qtTo, setQtTo] = useState("");
  const [qtAmount, setQtAmount] = useState("");
  const [qtPurpose, setQtPurpose] = useState("");
  const [pendingMobileTransfer, setPendingMobileTransfer] = useState<{
    payload: TransferPayload;
    preview: TransactionPreview;
  } | null>(null);

  async function loadAll(showSpinner = false) {
    if (showSpinner) setRefreshing(true);
    try {
      const [accRes, txRes, cardRes] = await Promise.all([
        api.accounts(),
        api.transactions(),
        api.cards(),
      ]);
      setSummary(accRes);
      setTransactions(txRes.transactions);
      setCards(cardRes.cards);
      setSelectedAccountId((prev) =>
        accRes.accounts.some((a) => a.id === prev) ? prev : accRes.accounts[0]?.id ?? ""
      );
      setQtFrom((prev) =>
        accRes.accounts.some((a) => a.id === prev) ? prev : accRes.accounts[0]?.id ?? ""
      );
      setQtTo((prev) =>
        accRes.accounts.some((a) => a.id === prev)
          ? prev
          : accRes.accounts[1]?.id ?? accRes.accounts[0]?.id ?? ""
      );
    } catch (err) {
      toast(
        err instanceof Error ? err.message : "Kontodaten konnten nicht geladen werden.",
        "error"
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }

  useEffect(() => {
    void loadAll(false);
  }, [dataVersion]);

  const accounts = summary?.accounts ?? [];
  const selectedAccount =
    accounts.find((a) => a.id === selectedAccountId) ?? accounts[0] ?? null;

  const selectedAccountTx = useMemo(() => {
    if (!selectedAccount) return [];
    return transactions.filter((t) => t.accountId === selectedAccount.id).slice(0, 6);
  }, [transactions, selectedAccount]);

  const selectedAccountCard = useMemo(() => {
    if (!selectedAccount) return null;
    return cards.find((c) => c.accountId === selectedAccount.id) ?? null;
  }, [cards, selectedAccount]);

  const filteredActivity = useMemo(() => {
    const q = activitySearch.trim().toLowerCase();
    return transactions.filter((t) => {
      if (activityFilterAcc !== "all" && t.accountId !== activityFilterAcc) return false;
      if (q) {
        return (
          t.counterparty.toLowerCase().includes(q) ||
          t.purpose.toLowerCase().includes(q) ||
          CATEGORY_LABELS[t.category].toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [transactions, activityFilterAcc, activitySearch]);

  const initials = (user?.fullName ?? "DK")
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const firstName = (user?.fullName ?? "Kunde").split(" ")[0];
  const standaloneLink = `${window.location.origin}/mobile`;

  function copyValue(key: string, text: string, label: string) {
    void navigator.clipboard?.writeText(text);
    setCopiedKey(key);
    toast(`${label} kopiert.`, "info");
    window.setTimeout(() => setCopiedKey(null), 1800);
  }

  async function shareIban(acc: Account) {
    const text = `${user?.fullName ?? "DKB Konto"}\n${acc.name}\nIBAN: ${acc.iban}\nBIC: ${acc.bic}`;
    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share({ title: `${acc.name} – IBAN`, text });
        return;
      } catch {
        // Fallback to modal/clipboard
      }
    }
    setIbanModalAcc(acc);
  }

  async function toggleCardFreeze(card: Card) {
    setUpdatingCardId(card.id);
    const nextStatus = card.status === "active" ? "frozen" : "active";
    try {
      const res = await api.updateCard(card.id, { status: nextStatus });
      setCards((prev) => prev.map((c) => (c.id === card.id ? res.card : c)));
      toast(
        nextStatus === "frozen"
          ? `${card.label} temporär gesperrt.`
          : `${card.label} wieder aktiviert.`,
        "info"
      );
    } catch (err) {
      toast(err instanceof Error ? err.message : "Kartenstatus konnte nicht geändert werden.", "error");
    } finally {
      setUpdatingCardId(null);
    }
  }

  async function toggleCardFlag(
    card: Card,
    field: "onlinePayments" | "foreignPayments" | "contactless"
  ) {
    setUpdatingCardId(card.id);
    try {
      const res = await api.updateCard(card.id, { [field]: !card[field] });
      setCards((prev) => prev.map((c) => (c.id === card.id ? res.card : c)));
      toast("Karteneinstellung gespeichert.");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Aktualisierung fehlgeschlagen.", "error");
    } finally {
      setUpdatingCardId(null);
    }
  }

  function submitQuickTransfer(e: FormEvent) {
    e.preventDefault();
    if (TRANSACTIONS_LOCKED) {
      toast(TRANSACTIONS_LOCKED_MESSAGE, "info");
      return;
    }
    const numeric = parseLocaleAmount(qtAmount);
    if (!Number.isFinite(numeric) || numeric <= 0) {
      toast("Bitte einen gültigen Betrag eingeben.", "error");
      return;
    }
    const source = accounts.find((a) => a.id === qtFrom);
    const dest = accounts.find((a) => a.id === qtTo);
    if (!source || !dest || source.id === dest.id) {
      toast("Bitte zwei verschiedene eigene Konten wählen.", "error");
      return;
    }
    if (source.availableBalance + 0.0001 < numeric) {
      toast("Das verfügbare Guthaben reicht für diese Umbuchung nicht aus.", "error");
      return;
    }

    const cleanPurpose = qtPurpose.trim() || "Mobile Umbuchung";
    setPendingMobileTransfer({
      payload: {
        fromAccountId: source.id,
        toAccountId: dest.id,
        mode: "internal",
        amount: numeric,
        purpose: cleanPurpose,
      },
      preview: {
        title: "Mobile Umbuchung",
        subtitle: "Sofortige Umbuchung zwischen eigenen Konten",
        amount: numeric,
        details: [
          { label: "Von Konto", value: source.name },
          { label: "Auf Konto", value: dest.name },
          { label: "Verwendungszweck", value: cleanPurpose },
        ],
        scaCode:
          numeric >= TRANSFER_SCA_THRESHOLD
            ? String(Math.floor(10 + Math.random() * 89))
            : undefined,
      },
    });
  }

  async function handleConfirmMobileTransfer(passcode: string) {
    if (!pendingMobileTransfer) return;
    const res = await api.transfer(pendingMobileTransfer.payload, passcode);
    setPendingMobileTransfer(null);
    toast(res.message);
    setQtAmount("");
    setQtPurpose("");
    setShowTransferSheet(false);
    refreshData();
  }

  return (
    <div className="min-h-screen bg-slate-100 dark:bg-[#040b15] sm:flex sm:items-start sm:justify-center sm:px-4 sm:py-6">
      {/* Standalone Mobile App Shell: edge-to-edge on phones, crisp 430px device frame on desktop */}
      <div className="relative flex min-h-screen w-full flex-col bg-canvas text-ink dark:bg-[#071221] dark:text-white sm:min-h-[820px] sm:max-w-[430px] sm:overflow-hidden sm:rounded-[38px] sm:border sm:border-slate-300/80 sm:shadow-2xl dark:sm:border-slate-800">
        {/* Top Mobile Header */}
        <header className="sticky top-0 z-30 border-b border-line/80 bg-white/90 px-4 pt-3.5 pb-3 backdrop-blur-md dark:border-slate-800/80 dark:bg-[#0a192e]/90">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setTab("profile")}
              className="flex min-w-0 items-center gap-2.5 text-left cursor-pointer"
            >
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-dkb to-dkb-navy text-xs font-extrabold text-white shadow-sm">
                {initials}
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-bold leading-tight text-ink dark:text-white">
                  Hallo, {firstName}
                </p>
                <div className="mt-0.5 flex items-center gap-1.5">
                  <span className="inline-block h-1.5 w-1.5 rounded-full bg-emerald-500" />
                  <span className="truncate text-[11px] font-medium text-muted dark:text-slate-400">
                    {user?.tier ?? "Aktivstatus"} · Mobil-Konto
                  </span>
                </div>
              </div>
            </button>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => void loadAll(true)}
                aria-label="Aktualisieren"
                className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-line bg-white text-muted transition hover:text-ink dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 cursor-pointer"
              >
                <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin text-dkb" : ""}`} />
              </button>
              <button
                type="button"
                onClick={togglePrivacyMode}
                aria-label={privacyMode ? "Beträge anzeigen" : "Beträge verbergen"}
                className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-line bg-white text-muted transition hover:text-ink dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 cursor-pointer"
              >
                {privacyMode ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
              <button
                type="button"
                onClick={toggleDarkMode}
                aria-label="Designmodus wechseln"
                className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-line bg-white text-muted transition hover:text-ink dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 cursor-pointer"
              >
                {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </button>
            </div>
          </div>
        </header>

        {/* Scrollable Content */}
        <main className="flex-1 space-y-5 overflow-y-auto px-4 pt-4 pb-24">
          {loading && !summary ? (
            <div className="space-y-4">
              <div className="h-40 animate-pulse rounded-3xl bg-slate-200/80 dark:bg-slate-800/70" />
              <div className="h-36 animate-pulse rounded-3xl bg-slate-200/80 dark:bg-slate-800/70" />
              <div className="h-48 animate-pulse rounded-2xl bg-slate-200/80 dark:bg-slate-800/70" />
            </div>
          ) : null}

          {/* TAB 1: ACCOUNTS OVERVIEW */}
          {!loading && tab === "accounts" ? (
            <>
              {/* Hero Total Balance */}
              <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-dkb-navy via-[#0e2e57] to-[#148dea] p-5 text-white shadow-lg">
                <div className="pointer-events-none absolute -top-16 -right-16 h-44 w-44 rounded-full bg-white/10 blur-2xl" />
                <div className="relative">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-sky-200">
                      Gesamtvermögen
                    </p>
                    <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-0.5 text-[10px] font-semibold text-sky-100">
                      <ShieldCheck className="h-3 w-3 text-emerald-300" />
                      Firestore Live
                    </span>
                  </div>
                  <p className="tabular-nums mt-1.5 text-3xl font-extrabold tracking-tight">
                    {formatCurrency(summary?.totalAssets ?? 0, privacyMode)}
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2 text-xs">
                    <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-1">
                      <Wallet className="h-3.5 w-3.5 text-sky-200" />
                      <span className="tabular-nums font-semibold">
                        {formatCurrency(summary?.totalLiquidity ?? 0, privacyMode)}
                      </span>
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-1">
                      <TrendingUp className="h-3.5 w-3.5 text-emerald-300" />
                      <span className="tabular-nums font-semibold">
                        {formatCurrency(summary?.depotValue ?? 0, privacyMode)}
                      </span>
                      <span className="tabular-nums text-emerald-200">
                        ({formatPercent(summary?.depotGainPct ?? 0)})
                      </span>
                    </span>
                  </div>

                  {/* Quick Actions Row */}
                  <div className="mt-4 grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      disabled={TRANSACTIONS_LOCKED}
                      onClick={() => {
                        if (TRANSACTIONS_LOCKED) {
                          toast(TRANSACTIONS_LOCKED_MESSAGE, "info");
                          return;
                        }
                        setShowTransferSheet(true);
                      }}
                      title={TRANSACTIONS_LOCKED ? TRANSACTIONS_LOCKED_MESSAGE : undefined}
                      className="flex flex-col items-center justify-center gap-1 rounded-2xl bg-white py-2.5 text-[11px] font-bold text-dkb-navy shadow-sm transition hover:bg-sky-50 disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
                    >
                      {TRANSACTIONS_LOCKED ? (
                        <>
                          <Lock className="h-4 w-4 text-amber-600" />
                          Gesperrt
                        </>
                      ) : (
                        <>
                          <ArrowLeftRight className="h-4 w-4 text-dkb" />
                          Umbuchen
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (selectedAccount) void shareIban(selectedAccount);
                      }}
                      className="flex flex-col items-center justify-center gap-1 rounded-2xl bg-white/15 py-2.5 text-[11px] font-semibold text-white backdrop-blur-sm transition hover:bg-white/25 cursor-pointer"
                    >
                      <Share2 className="h-4 w-4" />
                      IBAN teilen
                    </button>
                    <button
                      type="button"
                      onClick={onExitStandalone}
                      className="flex flex-col items-center justify-center gap-1 rounded-2xl bg-white/15 py-2.5 text-[11px] font-semibold text-white backdrop-blur-sm transition hover:bg-white/25 cursor-pointer"
                    >
                      <Monitor className="h-4 w-4" />
                      Vollansicht
                    </button>
                  </div>
                </div>
              </section>

              {/* Swipeable Account Cards Carousel */}
              <section>
                <div className="mb-2.5 flex items-center justify-between">
                  <h2 className="text-sm font-bold text-ink dark:text-white">
                    Meine Konten ({accounts.length})
                  </h2>
                  <span className="text-[11px] font-medium text-muted dark:text-slate-400">
                    Antippen zum Wechseln
                  </span>
                </div>

                <div className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2">
                  {accounts.map((acc) => {
                    const isSelected = acc.id === selectedAccount?.id;
                    return (
                      <button
                        key={acc.id}
                        type="button"
                        onClick={() => setSelectedAccountId(acc.id)}
                        className={`w-[264px] shrink-0 snap-center rounded-3xl bg-gradient-to-br ${ACCOUNT_GRADIENTS[acc.color]} p-4 text-left text-white shadow-md transition-all cursor-pointer ${
                          isSelected
                            ? "ring-2 ring-dkb ring-offset-2 ring-offset-canvas dark:ring-offset-[#071221]"
                            : "opacity-85 hover:opacity-100"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate text-sm font-bold">{acc.name}</p>
                            <p className="truncate text-[11px] text-white/75">{acc.productName}</p>
                          </div>
                          {acc.type === "savings" ? (
                            <PiggyBank className="h-5 w-5 shrink-0 text-white/85" />
                          ) : acc.type === "credit" ? (
                            <CreditCard className="h-5 w-5 shrink-0 text-white/85" />
                          ) : (
                            <Wallet className="h-5 w-5 shrink-0 text-white/85" />
                          )}
                        </div>

                        <p className="tabular-nums mt-5 text-2xl font-extrabold tracking-tight">
                          {formatCurrency(acc.balance, privacyMode)}
                        </p>

                        <div className="mt-2 flex items-center justify-between text-[11px] text-white/80">
                          <span className="font-mono">•••• {acc.iban.slice(-4)}</span>
                          {acc.interestRate ? (
                            <span className="font-semibold text-emerald-200">
                              {acc.interestRate.toFixed(2).replace(".", ",")} % p.a.
                            </span>
                          ) : acc.creditLimit ? (
                            <span>Limit {formatCurrency(acc.creditLimit, privacyMode)}</span>
                          ) : (
                            <span>Verf. {formatCurrency(acc.availableBalance, privacyMode)}</span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Carousel Dots */}
                <div className="mt-1 flex justify-center gap-1.5">
                  {accounts.map((acc) => (
                    <button
                      key={acc.id}
                      type="button"
                      aria-label={acc.name}
                      onClick={() => setSelectedAccountId(acc.id)}
                      className={`h-1.5 rounded-full transition-all cursor-pointer ${
                        acc.id === selectedAccount?.id
                          ? "w-5 bg-dkb"
                          : "w-1.5 bg-slate-300 dark:bg-slate-700"
                      }`}
                    />
                  ))}
                </div>
              </section>

              {/* Selected Account Detail Card */}
              {selectedAccount ? (
                <section className="dkb-card space-y-3 p-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-muted dark:text-slate-400">
                        Kontodetails · {selectedAccount.name}
                      </p>
                      <p className="mt-0.5 font-mono text-xs font-semibold text-ink dark:text-slate-200">
                        {selectedAccount.iban}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => copyValue(selectedAccount.id, selectedAccount.iban, "IBAN")}
                      className="inline-flex items-center gap-1 rounded-xl bg-dkb-soft px-2.5 py-1.5 text-xs font-semibold text-dkb dark:bg-sky-500/15 dark:text-sky-300 cursor-pointer"
                    >
                      {copiedKey === selectedAccount.id ? (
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

                  <div className="grid grid-cols-2 gap-2.5 border-t border-line pt-3 text-xs dark:border-slate-800">
                    <div className="rounded-xl bg-canvas px-3 py-2 dark:bg-slate-900/60">
                      <span className="text-muted dark:text-slate-400">Verfügbar</span>
                      <p className="tabular-nums mt-0.5 font-bold text-ink dark:text-white">
                        {formatCurrency(selectedAccount.availableBalance, privacyMode)}
                      </p>
                    </div>
                    <div className="rounded-xl bg-canvas px-3 py-2 dark:bg-slate-900/60">
                      <span className="text-muted dark:text-slate-400">BIC</span>
                      <p className="mt-0.5 font-mono font-bold text-ink dark:text-white">
                        {selectedAccount.bic}
                      </p>
                    </div>
                  </div>

                  {/* Linked Card Quick Freeze */}
                  {selectedAccountCard ? (
                    <div className="flex items-center justify-between gap-2 rounded-2xl border border-line bg-canvas px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-900/60">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <CreditCard className="h-4 w-4 shrink-0 text-dkb" />
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-ink dark:text-white">
                            {selectedAccountCard.label} (••{selectedAccountCard.last4})
                          </p>
                          <p className="text-[11px] text-muted dark:text-slate-400">
                            {selectedAccountCard.status === "active" ? "Aktiv" : "Temporär gesperrt"}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={updatingCardId === selectedAccountCard.id}
                        onClick={() => void toggleCardFreeze(selectedAccountCard)}
                        className={`inline-flex shrink-0 items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                          selectedAccountCard.status === "frozen"
                            ? "bg-emerald-600 text-white"
                            : "bg-slate-200 text-ink hover:bg-slate-300 dark:bg-slate-800 dark:text-slate-200"
                        }`}
                      >
                        {selectedAccountCard.status === "frozen" ? (
                          <>
                            <Unlock className="h-3.5 w-3.5" /> Entsperren
                          </>
                        ) : (
                          <>
                            <Snowflake className="h-3.5 w-3.5" /> Sperren
                          </>
                        )}
                      </button>
                    </div>
                  ) : null}
                </section>
              ) : null}

              {/* Selected Account Recent Transactions */}
              <section className="dkb-card p-4">
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="text-sm font-bold text-ink dark:text-white">
                    Umsätze · {selectedAccount?.name ?? "Konto"}
                  </h2>
                  <button
                    type="button"
                    onClick={() => {
                      setActivityFilterAcc(selectedAccount?.id ?? "all");
                      setTab("activity");
                    }}
                    className="text-xs font-semibold text-dkb hover:underline cursor-pointer"
                  >
                    Alle anzeigen
                  </button>
                </div>

                {selectedAccountTx.length === 0 ? (
                  <p className="py-5 text-center text-xs text-muted dark:text-slate-400">
                    Noch keine Buchungen auf diesem Konto.
                  </p>
                ) : (
                  <ul className="divide-y divide-line dark:divide-slate-800">
                    {selectedAccountTx.map((tx) => {
                      const incoming = tx.amount > 0;
                      return (
                        <li key={tx.id}>
                          <button
                            type="button"
                            onClick={() => setSelectedTx(tx)}
                            className="flex w-full items-center justify-between gap-2.5 py-3 text-left transition hover:opacity-80 cursor-pointer"
                          >
                            <div className="flex min-w-0 items-center gap-2.5">
                              <div
                                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                                  incoming
                                    ? "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400"
                                    : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                                }`}
                              >
                                {incoming ? (
                                  <ArrowDownLeft className="h-4 w-4" />
                                ) : (
                                  <ArrowUpRight className="h-4 w-4" />
                                )}
                              </div>
                              <div className="min-w-0">
                                <p className="truncate text-xs font-semibold text-ink dark:text-white">
                                  {tx.counterparty}
                                </p>
                                <p className="truncate text-[11px] text-muted dark:text-slate-400">
                                  {formatDateDe(tx.bookingDate)} · {CATEGORY_LABELS[tx.category]}
                                </p>
                              </div>
                            </div>
                            <span
                              className={`tabular-nums shrink-0 text-xs font-bold ${
                                incoming
                                  ? "text-emerald-600 dark:text-emerald-400"
                                  : "text-ink dark:text-slate-100"
                              }`}
                            >
                              {formatSignedCurrency(tx.amount, privacyMode)}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            </>
          ) : null}

          {/* TAB 2: MOBILE CARDS */}
          {!loading && tab === "cards" ? (
            <div className="space-y-4">
              <h2 className="text-base font-bold text-ink dark:text-white">Meine Karten</h2>
              {cards.map((card) => (
                <div key={card.id} className="dkb-card overflow-hidden">
                  <div
                    className={`p-5 text-white ${
                      card.status === "frozen"
                        ? "bg-gradient-to-br from-slate-600 to-slate-800"
                        : card.type === "Visa Debit"
                          ? "bg-gradient-to-br from-[#148dea] to-[#0b4b88]"
                          : "bg-gradient-to-br from-[#0f294a] to-[#1e293b]"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold uppercase tracking-wider text-sky-200">
                        {card.type}
                      </span>
                      <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[10px] font-semibold">
                        {card.status === "active" ? "Aktiv" : "Gesperrt"}
                      </span>
                    </div>
                    <p className="mt-5 font-mono text-base font-bold tracking-widest">
                      {card.maskedNumber}
                    </p>
                    <div className="mt-4 flex items-end justify-between text-xs">
                      <div>
                        <span className="block text-[10px] uppercase text-white/65">Inhaber</span>
                        <span className="font-semibold">{card.holderName}</span>
                      </div>
                      <div className="text-right">
                        <span className="block text-[10px] uppercase text-white/65">Gültig</span>
                        <span className="font-mono font-semibold">{card.expiry}</span>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-3 p-4">
                    <button
                      type="button"
                      disabled={updatingCardId === card.id}
                      onClick={() => void toggleCardFreeze(card)}
                      className={`w-full justify-center ${
                        card.status === "frozen" ? "dkb-btn-primary" : "dkb-btn-secondary"
                      } !py-2.5 !text-xs`}
                    >
                      {card.status === "frozen" ? (
                        <>
                          <Unlock className="h-4 w-4" /> Karte entsperren
                        </>
                      ) : (
                        <>
                          <Snowflake className="h-4 w-4" /> Karte temporär sperren
                        </>
                      )}
                    </button>

                    <div className="grid grid-cols-3 gap-2 pt-1 text-[11px]">
                      <button
                        type="button"
                        disabled={updatingCardId === card.id}
                        onClick={() => void toggleCardFlag(card, "contactless")}
                        className={`flex flex-col items-center gap-1 rounded-xl border p-2.5 font-semibold transition cursor-pointer ${
                          card.contactless
                            ? "border-dkb/40 bg-dkb-soft text-dkb dark:bg-sky-500/15 dark:text-sky-300"
                            : "border-line text-muted dark:border-slate-700"
                        }`}
                      >
                        <Wifi className="h-4 w-4" />
                        Kontaktlos
                      </button>
                      <button
                        type="button"
                        disabled={updatingCardId === card.id}
                        onClick={() => void toggleCardFlag(card, "onlinePayments")}
                        className={`flex flex-col items-center gap-1 rounded-xl border p-2.5 font-semibold transition cursor-pointer ${
                          card.onlinePayments
                            ? "border-dkb/40 bg-dkb-soft text-dkb dark:bg-sky-500/15 dark:text-sky-300"
                            : "border-line text-muted dark:border-slate-700"
                        }`}
                      >
                        <Lock className="h-4 w-4" />
                        Online
                      </button>
                      <button
                        type="button"
                        disabled={updatingCardId === card.id}
                        onClick={() => void toggleCardFlag(card, "foreignPayments")}
                        className={`flex flex-col items-center gap-1 rounded-xl border p-2.5 font-semibold transition cursor-pointer ${
                          card.foreignPayments
                            ? "border-dkb/40 bg-dkb-soft text-dkb dark:bg-sky-500/15 dark:text-sky-300"
                            : "border-line text-muted dark:border-slate-700"
                        }`}
                      >
                        <Globe className="h-4 w-4" />
                        Ausland
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : null}

          {/* TAB 3: ACTIVITY FEED */}
          {!loading && tab === "activity" ? (
            <div className="space-y-3.5">
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-muted" />
                <input
                  value={activitySearch}
                  onChange={(e) => setActivitySearch(e.target.value)}
                  placeholder="Empfänger, Zweck oder Kategorie …"
                  className="dkb-input !py-2.5 !pl-10 !text-sm"
                />
              </div>

              <div className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1">
                <button
                  type="button"
                  onClick={() => setActivityFilterAcc("all")}
                  className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                    activityFilterAcc === "all"
                      ? "bg-dkb text-white"
                      : "border border-line bg-white text-muted dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                  }`}
                >
                  Alle Konten
                </button>
                {accounts.map((acc) => (
                  <button
                    key={acc.id}
                    type="button"
                    onClick={() => setActivityFilterAcc(acc.id)}
                    className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                      activityFilterAcc === acc.id
                        ? "bg-dkb text-white"
                        : "border border-line bg-white text-muted dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                    }`}
                  >
                    {acc.name}
                  </button>
                ))}
              </div>

              <div className="dkb-card px-4 py-1">
                {filteredActivity.length === 0 ? (
                  <p className="py-8 text-center text-xs text-muted">
                    Keine passenden Umsätze gefunden.
                  </p>
                ) : (
                  <ul className="divide-y divide-line dark:divide-slate-800">
                    {filteredActivity.map((tx) => {
                      const incoming = tx.amount > 0;
                      return (
                        <li key={tx.id}>
                          <button
                            type="button"
                            onClick={() => setSelectedTx(tx)}
                            className="flex w-full items-center justify-between gap-2.5 py-3 text-left cursor-pointer"
                          >
                            <div className="min-w-0">
                              <p className="truncate text-xs font-semibold text-ink dark:text-white">
                                {tx.counterparty}
                              </p>
                              <p className="truncate text-[11px] text-muted dark:text-slate-400">
                                {formatDateDe(tx.bookingDate)} · {tx.purpose}
                              </p>
                            </div>
                            <span
                              className={`tabular-nums shrink-0 text-xs font-bold ${
                                incoming
                                  ? "text-emerald-600 dark:text-emerald-400"
                                  : "text-ink dark:text-slate-100"
                              }`}
                            >
                              {formatSignedCurrency(tx.amount, privacyMode)}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </div>
          ) : null}

          {/* TAB 4: STANDALONE USER PROFILE */}
          {!loading && tab === "profile" ? (
            <div className="space-y-4">
              <div className="dkb-card p-5 text-center">
                <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br from-dkb to-dkb-navy text-xl font-extrabold text-white shadow-md">
                  {initials}
                </div>
                <h2 className="mt-3 text-lg font-bold text-ink dark:text-white">
                  {user?.fullName ?? "DKB Konto"}
                </h2>
                <p className="text-xs text-muted dark:text-slate-400">{user?.email}</p>
                <div className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  {user?.tier ?? "Aktivstatus"} · seit {user?.customerSince}
                </div>
              </div>

              <div className="dkb-card space-y-3 p-4">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-ink dark:text-white">
                    Direktlink zur Mobil-Vorschau
                  </span>
                  <button
                    type="button"
                    onClick={() => copyValue("standalone-link", standaloneLink, "Mobil-Link")}
                    className="inline-flex items-center gap-1 rounded-lg bg-dkb-soft px-2.5 py-1 font-semibold text-dkb dark:bg-sky-500/15 dark:text-sky-300 cursor-pointer"
                  >
                    {copiedKey === "standalone-link" ? (
                      <>
                        <Check className="h-3.5 w-3.5" /> Kopiert
                      </>
                    ) : (
                      <>
                        <Link2 className="h-3.5 w-3.5" /> Kopieren
                      </>
                    )}
                  </button>
                </div>
                <p className="truncate rounded-xl bg-canvas px-3 py-2 font-mono text-[11px] text-muted dark:bg-slate-900/60 dark:text-slate-400">
                  {standaloneLink}
                </p>
              </div>

              <div className="dkb-card divide-y divide-line px-4 dark:divide-slate-800">
                <button
                  type="button"
                  onClick={togglePrivacyMode}
                  className="flex w-full items-center justify-between py-3.5 text-sm font-medium cursor-pointer"
                >
                  <span>Diskretionsmodus</span>
                  <span className="text-xs font-semibold text-dkb">
                    {privacyMode ? "Aktiv" : "Aus"}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={toggleDarkMode}
                  className="flex w-full items-center justify-between py-3.5 text-sm font-medium cursor-pointer"
                >
                  <span>Dunkler Modus</span>
                  <span className="text-xs font-semibold text-dkb">
                    {darkMode ? "Aktiv" : "Aus"}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={onExitStandalone}
                  className="flex w-full items-center justify-between py-3.5 text-sm font-medium text-dkb cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2">
                    <Monitor className="h-4 w-4" />
                    Vollständiges Web-Banking öffnen
                  </span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => void logout()}
                className="dkb-btn-secondary w-full justify-center !py-3 !text-red-600 dark:!text-red-400"
              >
                <LogOut className="h-4 w-4" />
                Abmelden
              </button>
            </div>
          ) : null}
        </main>

        {/* Bottom Mobile Standalone Tab Bar */}
        <nav className="sticky bottom-0 z-30 grid grid-cols-4 border-t border-line bg-white/95 px-2 py-2 backdrop-blur-md dark:border-slate-800 dark:bg-[#0a192e]/95">
          {(
            [
              { id: "accounts", label: "Konten", icon: Wallet },
              { id: "cards", label: "Karten", icon: CreditCard },
              { id: "activity", label: "Umsätze", icon: ListOrdered },
              { id: "profile", label: "Profil", icon: User },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`flex flex-col items-center gap-0.5 rounded-xl py-1.5 text-[11px] font-medium transition cursor-pointer ${
                  active
                    ? "font-bold text-dkb dark:text-sky-400"
                    : "text-muted dark:text-slate-400"
                }`}
              >
                <Icon className="h-5 w-5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Quick Transfer Sheet */}
        {showTransferSheet ? (
          <div
            className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 p-0 backdrop-blur-xs sm:items-center sm:p-4"
            onClick={() => setShowTransferSheet(false)}
          >
            <form
              onSubmit={submitQuickTransfer}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-[430px] space-y-4 rounded-t-3xl border border-line bg-white p-5 shadow-2xl dark:border-slate-800 dark:bg-[#0d1f36] sm:rounded-3xl"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-ink dark:text-white">
                  Schnell umbuchen
                </h3>
                <button
                  type="button"
                  onClick={() => setShowTransferSheet(false)}
                  className="rounded-full p-1.5 text-muted hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-muted dark:text-slate-400">
                    Von
                  </label>
                  <select
                    value={qtFrom}
                    onChange={(e) => setQtFrom(e.target.value)}
                    className="dkb-input !py-2 !text-sm"
                  >
                    {accounts.map((a) => (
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
                    onChange={(e) => setQtTo(e.target.value)}
                    className="dkb-input !py-2 !text-sm"
                  >
                    {accounts.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-muted dark:text-slate-400">
                  Betrag (€)
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={qtAmount}
                  onChange={(e) => setQtAmount(e.target.value)}
                  placeholder="z. B. 150,00"
                  className="dkb-input tabular-nums text-lg font-bold"
                  required
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-muted dark:text-slate-400">
                  Verwendungszweck (optional)
                </label>
                <input
                  type="text"
                  value={qtPurpose}
                  onChange={(e) => setQtPurpose(e.target.value)}
                  placeholder="Mobile Umbuchung"
                  className="dkb-input !text-sm"
                />
              </div>

              <button
                type="submit"
                disabled={TRANSACTIONS_LOCKED}
                className="dkb-btn-primary h-11 w-full justify-center"
              >
                <Lock className="h-4 w-4" aria-hidden="true" />
                {TRANSACTIONS_LOCKED ? "Überweisung gesperrt" : "Mit Passcode umbuchen"}
              </button>
            </form>
          </div>
        ) : null}

        {/* Transaction Detail Modal */}
        {selectedTx ? (
          <div
            className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 backdrop-blur-xs sm:items-center sm:p-4"
            onClick={() => setSelectedTx(null)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-[430px] space-y-4 rounded-t-3xl border border-line bg-white p-5 shadow-2xl dark:border-slate-800 dark:bg-[#0d1f36] sm:rounded-3xl"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="rounded-full bg-dkb-soft px-2.5 py-0.5 text-[11px] font-semibold text-dkb dark:bg-sky-500/15 dark:text-sky-300">
                    {CATEGORY_LABELS[selectedTx.category]}
                  </span>
                  <h3 className="mt-2 text-base font-bold text-ink dark:text-white">
                    {selectedTx.counterparty}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedTx(null)}
                  className="rounded-full p-1.5 text-muted hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <p
                className={`tabular-nums text-2xl font-extrabold ${
                  selectedTx.amount > 0
                    ? "text-emerald-600 dark:text-emerald-400"
                    : "text-ink dark:text-white"
                }`}
              >
                {formatSignedCurrency(selectedTx.amount, privacyMode)}
              </p>

              <dl className="space-y-2 border-t border-line pt-3 text-xs dark:border-slate-800">
                <div className="flex justify-between gap-4">
                  <dt className="text-muted dark:text-slate-400">Buchungstag</dt>
                  <dd className="font-semibold">{formatDateDe(selectedTx.bookingDate)}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-muted dark:text-slate-400">Status</dt>
                  <dd className="font-semibold">
                    {selectedTx.status === "booked" ? "Gebucht" : "Vorgemerkt"}
                  </dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-muted dark:text-slate-400">Verwendungszweck</dt>
                  <dd className="text-right font-semibold">{selectedTx.purpose}</dd>
                </div>
                {selectedTx.counterpartyIban ? (
                  <div className="flex justify-between gap-4">
                    <dt className="text-muted dark:text-slate-400">IBAN</dt>
                    <dd className="font-mono font-semibold">{selectedTx.counterpartyIban}</dd>
                  </div>
                ) : null}
              </dl>
            </div>
          </div>
        ) : null}

        {/* IBAN Share Modal */}
        {ibanModalAcc ? (
          <div
            className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 backdrop-blur-xs sm:items-center sm:p-4"
            onClick={() => setIbanModalAcc(null)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-[430px] space-y-4 rounded-t-3xl border border-line bg-white p-5 shadow-2xl dark:border-slate-800 dark:bg-[#0d1f36] sm:rounded-3xl"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-ink dark:text-white">
                  Kontoverbindung · {ibanModalAcc.name}
                </h3>
                <button
                  type="button"
                  onClick={() => setIbanModalAcc(null)}
                  className="rounded-full p-1.5 text-muted hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="space-y-2 rounded-2xl bg-canvas p-4 text-xs dark:bg-slate-900/60">
                <div>
                  <span className="text-muted dark:text-slate-400">Kontoinhaber</span>
                  <p className="mt-0.5 font-bold text-ink dark:text-white">
                    {user?.fullName ?? "DKB Konto"}
                  </p>
                </div>
                <div>
                  <span className="text-muted dark:text-slate-400">IBAN</span>
                  <p className="mt-0.5 font-mono text-sm font-bold text-ink dark:text-white">
                    {ibanModalAcc.iban}
                  </p>
                </div>
                <div>
                  <span className="text-muted dark:text-slate-400">BIC</span>
                  <p className="mt-0.5 font-mono font-bold text-ink dark:text-white">
                    {ibanModalAcc.bic}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  copyValue(
                    `share-${ibanModalAcc.id}`,
                    `${user?.fullName ?? "DKB Konto"}\nIBAN: ${ibanModalAcc.iban}\nBIC: ${ibanModalAcc.bic}`,
                    "Kontoverbindung"
                  );
                  setIbanModalAcc(null);
                }}
                className="dkb-btn-primary h-11 w-full justify-center"
              >
                <Copy className="h-4 w-4" />
                Kontodaten kopieren
              </button>
            </div>
          </div>
        ) : null}

        <TransactionPasscodeModal
          open={Boolean(pendingMobileTransfer)}
          preview={pendingMobileTransfer?.preview ?? null}
          onConfirm={handleConfirmMobileTransfer}
          onCancel={() => setPendingMobileTransfer(null)}
        />
      </div>
    </div>
  );
}
