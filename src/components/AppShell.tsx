import { type ReactNode } from "react";
import {
  ArrowLeftRight,
  BarChart3,
  CreditCard,
  Eye,
  EyeOff,
  Home,
  ListOrdered,
  LogOut,
  Mail,
  Moon,
  Settings,
  Smartphone,
  Sun,
  TrendingUp,
} from "lucide-react";
import { Wordmark } from "@/components/logo";
import { useApp } from "@/context/AppContext";

export type AppRoute =
  | "dashboard"
  | "transactions"
  | "transfers"
  | "cards"
  | "depot"
  | "mailbox"
  | "analytics"
  | "settings";

interface NavItem {
  id: AppRoute;
  label: string;
  shortLabel: string;
  icon: typeof Home;
}

const NAV_ITEMS: NavItem[] = [
  { id: "dashboard", label: "Finanzstatus", shortLabel: "Start", icon: Home },
  { id: "transactions", label: "Umsätze", shortLabel: "Umsätze", icon: ListOrdered },
  { id: "transfers", label: "Überweisen", shortLabel: "Überw.", icon: ArrowLeftRight },
  { id: "cards", label: "Karten", shortLabel: "Karten", icon: CreditCard },
  { id: "depot", label: "Depot", shortLabel: "Depot", icon: TrendingUp },
  { id: "mailbox", label: "Postfach", shortLabel: "Postfach", icon: Mail },
  { id: "analytics", label: "Analysen", shortLabel: "Analysen", icon: BarChart3 },
  { id: "settings", label: "Einstellungen", shortLabel: "Profil", icon: Settings },
];

export function AppShell({
  route,
  onNavigate,
  onOpenMobilePreview,
  title,
  subtitle,
  action,
  children,
}: {
  route: AppRoute;
  onNavigate: (r: AppRoute) => void;
  onOpenMobilePreview?: () => void;
  title: string;
  subtitle?: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  const {
    user,
    unreadMessages,
    darkMode,
    privacyMode,
    toggleDarkMode,
    togglePrivacyMode,
    logout,
  } = useApp();

  const initials = (user?.fullName ?? "DB")
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="flex min-h-screen bg-canvas dark:bg-[#071221]">
      {/* Desktop Sidebar */}
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-line bg-white px-4 py-5 dark:border-slate-800/80 dark:bg-[#0a192e] lg:flex">
        <div className="flex items-center justify-between px-2">
          <Wordmark />
        </div>

        <nav className="mt-8 flex-1 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = route === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors cursor-pointer ${
                  active
                    ? "bg-dkb-soft text-dkb font-semibold dark:bg-sky-500/15 dark:text-sky-300"
                    : "text-muted hover:bg-slate-100 hover:text-ink dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-white"
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon className="h-[18px] w-[18px]" />
                  {item.label}
                </span>
                {item.id === "mailbox" && unreadMessages > 0 ? (
                  <span className="tabular-nums rounded-full bg-dkb px-2 py-0.5 text-[11px] font-bold text-white">
                    {unreadMessages}
                  </span>
                ) : null}
              </button>
            );
          })}
        </nav>

        {/* User profile footer */}
        <div className="mt-4 space-y-2.5 border-t border-line pt-4 dark:border-slate-800">
          {onOpenMobilePreview ? (
            <button
              type="button"
              onClick={onOpenMobilePreview}
              className="flex w-full items-center gap-2.5 rounded-xl bg-dkb-soft px-3 py-2 text-xs font-semibold text-dkb transition hover:bg-dkb hover:text-white dark:bg-sky-500/15 dark:text-sky-300 dark:hover:bg-dkb dark:hover:text-white cursor-pointer"
            >
              <Smartphone className="h-4 w-4" />
              Mobil-Vorschau (/mobile)
            </button>
          ) : null}

          <button
            type="button"
            onClick={() => onNavigate("settings")}
            className="flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left transition-colors hover:bg-slate-100 dark:hover:bg-slate-800/70 cursor-pointer"
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-dkb-navy text-xs font-bold text-white dark:bg-dkb">
              {initials}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-ink dark:text-white">
                {user?.fullName ?? "Mein Konto"}
              </p>
              <p className="truncate text-xs text-muted dark:text-slate-400">
                {user?.tier ?? "Aktivstatus"}
              </p>
            </div>
          </button>

          <div>
            <button
              type="button"
              onClick={() => void logout()}
              title="Abmelden"
              className="dkb-btn-secondary w-full !py-2 !text-xs"
            >
              <LogOut className="h-3.5 w-3.5" />
              Logout
            </button>
          </div>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 border-b border-line bg-white/85 backdrop-blur-md dark:border-slate-800/80 dark:bg-[#0a192e]/85">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
            <div className="flex items-center gap-3 lg:hidden">
              <Wordmark />
            </div>

            <div className="flex items-center gap-2">
              {onOpenMobilePreview ? (
                <button
                  type="button"
                  onClick={onOpenMobilePreview}
                  title="Standalone Mobil-Vorschau öffnen"
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-dkb/30 bg-dkb-soft px-2.5 text-xs font-semibold text-dkb transition-colors hover:bg-dkb hover:text-white dark:border-sky-500/30 dark:bg-sky-500/15 dark:text-sky-300 cursor-pointer"
                >
                  <Smartphone className="h-4 w-4" />
                  <span className="hidden sm:inline">Mobil-Vorschau</span>
                </button>
              ) : null}

              <button
                type="button"
                onClick={togglePrivacyMode}
                title={privacyMode ? "Beträge anzeigen" : "Beträge verbergen"}
                className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-line bg-white text-muted transition-colors hover:bg-slate-50 hover:text-ink dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
              >
                {privacyMode ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>

              <button
                type="button"
                onClick={toggleDarkMode}
                title={darkMode ? "Heller Modus" : "Dunkler Modus"}
                className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-line bg-white text-muted transition-colors hover:bg-slate-50 hover:text-ink dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
              >
                {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </button>

              <button
                type="button"
                onClick={() => onNavigate("mailbox")}
                title="Postfach"
                className="relative inline-flex h-9 w-9 items-center justify-center rounded-xl border border-line bg-white text-muted transition-colors hover:bg-slate-50 hover:text-ink dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
              >
                <Mail className="h-4 w-4" />
                {unreadMessages > 0 ? (
                  <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-dkb px-1 text-[10px] font-bold text-white">
                    {unreadMessages}
                  </span>
                ) : null}
              </button>

              <button
                type="button"
                onClick={() => onNavigate("transfers")}
                className="dkb-btn-primary hidden !py-2 !text-sm sm:inline-flex"
              >
                <ArrowLeftRight className="h-4 w-4" />
                Überweisen
              </button>
            </div>
          </div>
        </header>

        {/* Page Content */}
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-6 pb-24 sm:px-6 lg:px-8 lg:pb-12">
          <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-ink dark:text-white sm:text-3xl">
                {title}
              </h1>
              {subtitle ? (
                <p className="mt-1 text-sm text-muted dark:text-slate-400">{subtitle}</p>
              ) : null}
            </div>
            {action ? <div className="shrink-0">{action}</div> : null}
          </div>

          <div className="animate-fade-in">{children}</div>

          <footer className="mt-12 border-t border-line pt-5 text-center text-xs text-muted dark:border-slate-800 dark:text-slate-500">
            DKB Online-Banking · Cloud Firestore & Firebase Auth
          </footer>
        </main>
      </div>

      {/* Mobile Bottom Nav */}
      <nav className="fixed inset-x-0 bottom-0 z-40 flex items-center justify-around border-t border-line bg-white/95 px-2 py-2 backdrop-blur-md dark:border-slate-800 dark:bg-[#0a192e]/95 lg:hidden">
        {NAV_ITEMS.slice(0, 5).map((item) => {
          const Icon = item.icon;
          const active = route === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              className={`flex flex-col items-center gap-0.5 rounded-xl px-3 py-1.5 text-[11px] font-medium transition-colors cursor-pointer ${
                active
                  ? "text-dkb font-semibold dark:text-sky-400"
                  : "text-muted dark:text-slate-400"
              }`}
            >
              <Icon className="h-5 w-5" />
              <span>{item.shortLabel}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
