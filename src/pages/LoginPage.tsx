import { useEffect, useState } from "react";
import {
  Database,
  ExternalLink,
  Lock,
  Moon,
  ShieldCheck,
  Sparkles,
  Sun,
} from "lucide-react";
import { Wordmark } from "@/components/logo";
import { useApp } from "@/context/AppContext";
import { api } from "@/lib/api";

const POPUP_FALLBACK_CODES = new Set([
  "auth/popup-blocked",
  "auth/popup-closed-by-user",
  "auth/cancelled-popup-request",
  "auth/unauthorized-domain",
]);

function getFirebaseErrorCode(err: unknown): string {
  if (err && typeof err === "object" && "code" in err && typeof err.code === "string") {
    return err.code;
  }
  return "";
}

export function LoginPage() {
  const { darkMode, toggleDarkMode, setAuthenticatedUser, toast } = useApp();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [showOpenInBrowser, setShowOpenInBrowser] = useState(false);

  const standaloneUrl = (() => {
    const url = new URL(window.location.href);
    if (url.hostname === "127.0.0.1") {
      url.hostname = "localhost";
    }
    return url.toString();
  })();

  useEffect(() => {
    if (window.location.hostname === "127.0.0.1") {
      const next = new URL(window.location.href);
      next.hostname = "localhost";
      window.location.replace(next.toString());
      return;
    }
    if (window.self !== window.top) {
      setShowOpenInBrowser(true);
    }
  }, []);

  async function handleGoogleSignIn() {
    setError("");
    setSubmitting(true);
    try {
      const profile = await api.signInWithGoogle();
      setAuthenticatedUser(profile);
      toast(`Willkommen, ${profile.fullName.split(" ")[0]}!`);
    } catch (err) {
      const code = getFirebaseErrorCode(err);
      if (POPUP_FALLBACK_CODES.has(code)) {
        setShowOpenInBrowser(true);
      }
      if (code === "auth/unauthorized-domain") {
        setError(
          "Diese Domain ist noch nicht für Google Sign-In autorisiert oder wird noch propagiert. Bitte kurz warten und neu laden oder im Browser öffnen."
        );
      } else if (code === "auth/popup-blocked" || code === "auth/popup-closed-by-user") {
        setError("Das Google-Anmeldefenster wurde blockiert oder geschlossen. Bitte erneut versuchen oder die App direkt im Browser öffnen.");
      } else {
        setError(err instanceof Error ? err.message : "Anmeldung mit Google fehlgeschlagen.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-canvas dark:bg-[#071221]">
      {/* Header */}
      <header className="border-b border-line bg-white/90 backdrop-blur-md dark:border-slate-800/80 dark:bg-[#0a192e]/90">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 sm:px-6 sm:py-4">
          <Wordmark showTagline />
          <div className="flex items-center gap-3">
            <span className="hidden items-center gap-1.5 text-xs font-medium text-muted dark:text-slate-400 sm:inline-flex">
              <Lock className="h-3.5 w-3.5 text-emerald-500" />
              Firebase Auth · Sicherer Login
            </span>
            <button
              type="button"
              onClick={toggleDarkMode}
              aria-label="Designmodus wechseln"
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-line bg-white text-muted hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 cursor-pointer"
            >
              {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto grid w-full max-w-6xl flex-1 grid-cols-1 items-start gap-6 px-4 py-6 sm:px-6 sm:py-10 lg:grid-cols-12 lg:items-center lg:gap-10 lg:py-16">
        {/* Login Card */}
        <section className="w-full lg:col-span-6">
          <div className="dkb-card mx-auto max-w-md p-5 sm:p-9">
            <div className="mb-6">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-dkb-soft px-3 py-1 text-xs font-semibold text-dkb dark:bg-sky-500/15 dark:text-sky-300">
                <Sparkles className="h-3.5 w-3.5" />
                Web-Banking 2026
              </span>
              <h1 className="mt-4 text-3xl font-bold tracking-tight text-ink dark:text-white">
                Anmelden
              </h1>
              <p className="mt-1.5 text-sm text-muted dark:text-slate-400">
                Melde dich mit deinem Google-Konto an. Deine Konten, Buchungen, Karten und Depotdaten werden sicher in deinem privaten Cloud Firestore Bereich gespeichert.
              </p>
            </div>

            {error ? (
              <div
                role="alert"
                className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300"
              >
                {error}
              </div>
            ) : null}

            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleGoogleSignIn()}
              className="dkb-btn-primary h-12 w-full justify-center gap-3 text-base"
            >
              <svg className="h-5 w-5" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="currentColor"
                  d="M21.35 11.1H12v2.98h5.37c-.23 1.48-1.69 4.35-5.37 4.35-3.23 0-5.87-2.67-5.87-5.93s2.64-5.93 5.87-5.93c1.84 0 3.07.78 3.77 1.45l2.57-2.48C16.7 4.02 14.56 3.1 12 3.1 6.97 3.1 2.9 7.17 2.9 12.2S6.97 21.3 12 21.3c6.93 0 9.15-4.86 9.15-7.38 0-.5-.05-.88-.12-1.26l.32-1.56Z"
                />
              </svg>
              {submitting ? "Anmeldung läuft …" : "Mit Google anmelden"}
            </button>

            {showOpenInBrowser ? (
              <div className="mt-4 rounded-xl border border-sky-200 bg-sky-50/70 p-3.5 text-center dark:border-sky-500/30 dark:bg-sky-500/10">
                <p className="text-xs text-muted dark:text-slate-300">
                  Eingebettete Vorschau erkannt oder Popup blockiert?
                </p>
                <a
                  href={standaloneUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-dkb hover:underline dark:text-sky-300"
                >
                  Open in Browser to Sign In
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </div>
            ) : null}

            <div className="mt-6 rounded-2xl border border-line bg-canvas p-4 text-xs text-muted dark:border-slate-700/70 dark:bg-slate-900/50 dark:text-slate-400">
              <p className="font-semibold text-ink dark:text-slate-200">
                Automatische Ersteinrichtung
              </p>
              <p className="mt-1 leading-5">
                Beim ersten Login werden deine persönlichen Startkonten (Girokonto, Tagesgeld, Gemeinschaftskonto, Visa Kreditkarte und Depot) automatisch in Firestore angelegt.
              </p>
            </div>
          </div>
        </section>

        {/* Feature / Security Column */}
        <section className="hidden space-y-6 lg:col-span-6 lg:block">
          <div className="rounded-3xl bg-gradient-to-br from-dkb-navy via-[#0e2a4f] to-[#0d5fa3] p-8 text-white shadow-xl sm:p-10">
            <p className="text-xs font-bold uppercase tracking-widest text-sky-300">
              DKB Web-Banking · Firebase
            </p>
            <h2 className="mt-3 text-3xl font-bold leading-tight sm:text-4xl">
              Dein modernes Online-Banking in der Cloud.
            </h2>
            <p className="mt-4 text-sm leading-6 text-sky-100/90">
              Finanzstatus, Echtzeit-Überweisungen, Daueraufträge, Kartensteuerung,
              Depot-Orders, Postfach und 2FA-Freigabe — dauerhaft gespeichert mit
              Cloud Firestore und geschützt durch Firebase Authentication.
            </p>

            <div className="mt-8 grid gap-4 sm:grid-cols-2">
              <div className="rounded-2xl bg-white/10 p-4 backdrop-blur-sm">
                <ShieldCheck className="h-5 w-5 text-emerald-300" />
                <h3 className="mt-2.5 text-sm font-semibold">Firebase Authentication</h3>
                <p className="mt-1 text-xs leading-5 text-sky-100/80">
                  Sichere Google-Anmeldung mit strikt benutzergebundenen Sicherheitsregeln.
                </p>
              </div>
              <div className="rounded-2xl bg-white/10 p-4 backdrop-blur-sm">
                <Database className="h-5 w-5 text-sky-300" />
                <h3 className="mt-2.5 text-sm font-semibold">Cloud Firestore Persistenz</h3>
                <p className="mt-1 text-xs leading-5 text-sky-100/80">
                  Alle Kontostände, Überweisungen, Kartenlimits und Depot-Orders bleiben dauerhaft erhalten.
                </p>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-line bg-white px-4 py-5 text-center text-xs text-muted dark:border-slate-800 dark:bg-[#0a192e] dark:text-slate-400">
        DKB Online-Banking · Powered by Firebase & Google Cloud
      </footer>
    </div>
  );
}
