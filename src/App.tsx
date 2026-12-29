import { useEffect, useState } from "react";
import { AppShell, type AppRoute } from "@/components/AppShell";
import { AppProvider, useApp } from "@/context/AppContext";
import { AnalyticsPage } from "@/pages/AnalyticsPage";
import { CardsPage } from "@/pages/CardsPage";
import { DashboardPage } from "@/pages/DashboardPage";
import { DepotPage } from "@/pages/DepotPage";
import { LoginPage } from "@/pages/LoginPage";
import { MailboxPage } from "@/pages/MailboxPage";
import { MobileAccountPreview } from "@/pages/MobileAccountPreview";
import { SettingsPage } from "@/pages/SettingsPage";
import { TransactionsPage } from "@/pages/TransactionsPage";
import { TransfersPage } from "@/pages/TransfersPage";

const PAGE_META: Record<AppRoute, { title: string; subtitle: string }> = {
  dashboard: {
    title: "Finanzstatus",
    subtitle: "Alle Konten, Karten und Depotwerte auf einen Blick",
  },
  transactions: {
    title: "Umsätze",
    subtitle: "Durchsuche, filtere und exportiere deine Buchungen",
  },
  transfers: {
    title: "Überweisen & Aufträge",
    subtitle: "SEPA, Echtzeit-Überweisung, Umbuchung und Daueraufträge",
  },
  cards: {
    title: "Kartenverwaltung",
    subtitle: "Steuere Visa Debit & Credit in Echtzeit",
  },
  depot: {
    title: "Depot",
    subtitle: "Wertpapierbestand, Entwicklung und simulierte Orders",
  },
  mailbox: {
    title: "Postfach",
    subtitle: "Kontoauszüge, Zinsmitteilungen und Sicherheits-Hinweise",
  },
  analytics: {
    title: "Finanzanalysen",
    subtitle: "Cashflow, Sparquote und Ausgaben nach Kategorie",
  },
  settings: {
    title: "Einstellungen & Profil",
    subtitle: "Persönliche Daten und Darstellung",
  },
};

function isMobileStandaloneLocation(): boolean {
  const path = window.location.pathname.replace(/\/+$/, "");
  const params = new URLSearchParams(window.location.search);
  return path === "/mobile" || params.get("view") === "mobile";
}

function BankingApp() {
  const { user, loading } = useApp();
  const [route, setRoute] = useState<AppRoute>("dashboard");
  const [mobileStandalone, setMobileStandalone] = useState<boolean>(() =>
    isMobileStandaloneLocation()
  );

  useEffect(() => {
    const onPopState = () => setMobileStandalone(isMobileStandaloneLocation());
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  useEffect(() => {
    const path = window.location.pathname.replace(/\/+$/, "");
    if (user && path === "/login") {
      window.history.replaceState({}, "", "/");
    }
  }, [user]);

  function openMobileStandalone() {
    if (window.location.pathname !== "/mobile") {
      window.history.pushState({}, "", "/mobile");
    }
    setMobileStandalone(true);
  }

  function exitMobileStandalone() {
    if (window.location.pathname === "/mobile" || window.location.search.includes("view=mobile")) {
      window.history.pushState({}, "", "/");
    }
    setMobileStandalone(false);
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-canvas dark:bg-[#071221]">
        <div className="flex flex-col items-center gap-3">
          <div className="h-9 w-9 animate-spin rounded-full border-3 border-dkb border-t-transparent" />
          <p className="text-sm font-medium text-muted dark:text-slate-400">
            DKB Web-Banking wird geladen …
          </p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <LoginPage />;
  }

  if (mobileStandalone) {
    return <MobileAccountPreview onExitStandalone={exitMobileStandalone} />;
  }

  const meta = PAGE_META[route];

  return (
    <AppShell
      route={route}
      onNavigate={setRoute}
      onOpenMobilePreview={openMobileStandalone}
      title={meta.title}
      subtitle={meta.subtitle}
    >
      {route === "dashboard" ? <DashboardPage onNavigate={setRoute} /> : null}
      {route === "transactions" ? <TransactionsPage /> : null}
      {route === "transfers" ? <TransfersPage /> : null}
      {route === "cards" ? <CardsPage /> : null}
      {route === "depot" ? <DepotPage /> : null}
      {route === "mailbox" ? <MailboxPage /> : null}
      {route === "analytics" ? <AnalyticsPage /> : null}
      {route === "settings" ? <SettingsPage /> : null}
    </AppShell>
  );
}

export default function App() {
  return (
    <AppProvider>
      <BankingApp />
    </AppProvider>
  );
}
