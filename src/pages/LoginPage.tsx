import { useEffect, useState, type FormEvent } from "react";
import {
  ArrowRight,
  ExternalLink,
  Eye,
  EyeOff,
  Lock,
  Moon,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Sun,
} from "lucide-react";
import { Wordmark } from "@/components/logo";
import { TwoFactorModal } from "@/components/TwoFactorModal";
import { useApp } from "@/context/AppContext";
import { api } from "@/lib/api";

const POPUP_FALLBACK_CODES = new Set([
  "auth/popup-blocked",
  "auth/popup-closed-by-user",
  "auth/cancelled-popup-request",
  "auth/unauthorized-domain",
]);

interface PendingLoginChallenge {
  mode: "signin" | "register";
  email: string;
  password: string;
  fullName?: string;
  verificationCode: string;
  expiresAt: number;
  summary: string;
}

function getFirebaseErrorCode(err: unknown): string {
  if (err && typeof err === "object" && "code" in err && typeof err.code === "string") {
    return err.code;
  }
  return "";
}

function formatAuthError(err: unknown): string {
  const code = getFirebaseErrorCode(err);
  switch (code) {
    case "auth/invalid-credential":
    case "auth/wrong-password":
    case "auth/user-not-found":
      return "E-Mail oder Passwort / PIN ungültig.";
    case "auth/invalid-email":
      return "Bitte eine gültige E-Mail-Adresse eingeben.";
    case "auth/weak-password":
      return "Das Passwort / die PIN muss mindestens 6 Zeichen lang sein.";
    case "auth/email-already-in-use":
      return "Für diese E-Mail-Adresse existiert bereits ein Konto. Bitte melde dich an.";
    case "auth/operation-not-allowed":
      return "E-Mail/Passwort-Anmeldung ist in der Firebase Console noch nicht aktiviert. Aktiviere den Anbieter unter Authentication → Sign-in method oder melde dich mit Google an.";
    case "auth/too-many-requests":
      return "Zu viele Anmeldeversuche. Bitte kurz warten und erneut versuchen.";
    case "auth/unauthorized-domain":
      return "Diese Domain ist noch nicht für Google Sign-In autorisiert oder wird noch propagiert. Bitte kurz warten und neu laden.";
    case "auth/popup-blocked":
    case "auth/popup-closed-by-user":
      return "Das Google-Anmeldefenster wurde blockiert oder geschlossen. Bitte erneut versuchen oder im Browser öffnen.";
    default:
      return err instanceof Error ? err.message : "Anmeldung fehlgeschlagen.";
  }
}

export function LoginPage() {
  const { darkMode, toggleDarkMode, setAuthenticatedUser, toast } = useApp();
  const [authMode, setAuthMode] = useState<"signin" | "register">("signin");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [pin, setPin] = useState("");
  const [showPin, setShowPin] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [googleSubmitting, setGoogleSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [showOpenInBrowser, setShowOpenInBrowser] = useState(false);
  const [challenge, setChallenge] = useState<PendingLoginChallenge | null>(null);
  const [approving, setApproving] = useState(false);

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

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");
    const cleanEmail = email.trim();
    if (!cleanEmail || !pin) {
      setError("Bitte E-Mail-Adresse und Passwort / PIN eingeben.");
      return;
    }
    if (pin.length < 6) {
      setError("Das Passwort / die PIN muss mindestens 6 Zeichen lang sein.");
      return;
    }

    const verificationCode = String(Math.floor(10 + Math.random() * 89));
    setChallenge({
      mode: authMode,
      email: cleanEmail,
      password: pin,
      fullName: authMode === "register" ? fullName.trim() : undefined,
      verificationCode,
      expiresAt: Date.now() + 5 * 60 * 1000,
      summary:
        authMode === "register"
          ? `Registrierung im Web-Banking (${cleanEmail})`
          : `Anmeldung im Web-Banking (${cleanEmail})`,
    });
  }

  async function handleApprove2fa(approve: boolean) {
    if (!challenge) return;
    if (!approve) {
      setChallenge(null);
      toast("Anmeldung wurde abgelehnt.", "info");
      return;
    }

    setApproving(true);
    setSubmitting(true);
    try {
      const profile =
        challenge.mode === "register"
          ? await api.registerWithEmail(challenge.email, challenge.password, challenge.fullName)
          : await api.signInWithEmail(challenge.email, challenge.password);
      setChallenge(null);
      setAuthenticatedUser(profile);
      toast(
        challenge.mode === "register"
          ? `Konto erstellt — willkommen, ${profile.fullName.split(" ")[0]}!`
          : `Erfolgreich angemeldet, ${profile.fullName.split(" ")[0]}!`
      );
    } catch (err) {
      setChallenge(null);
      setError(formatAuthError(err));
    } finally {
      setApproving(false);
      setSubmitting(false);
    }
  }

  async function handleGoogleSignIn() {
    setError("");
    setGoogleSubmitting(true);
    try {
      const profile = await api.signInWithGoogle();
      setAuthenticatedUser(profile);
      toast(`Willkommen zurück, ${profile.fullName.split(" ")[0]}!`);
    } catch (err) {
      const code = getFirebaseErrorCode(err);
      if (POPUP_FALLBACK_CODES.has(code)) {
        setShowOpenInBrowser(true);
      }
      setError(formatAuthError(err));
    } finally {
      setGoogleSubmitting(false);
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
              Sicherer Login-Bereich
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
            <div className="mb-5 sm:mb-6">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-dkb-soft px-3 py-1 text-xs font-semibold text-dkb dark:bg-sky-500/15 dark:text-sky-300">
                <Sparkles className="h-3.5 w-3.5" />
                Web-Banking 2026
              </span>
              <h1 className="mt-4 text-3xl font-bold tracking-tight text-ink dark:text-white">
                {authMode === "signin" ? "Anmelden" : "Konto erstellen"}
              </h1>
              <p className="mt-1.5 text-sm text-muted dark:text-slate-400">
                {authMode === "signin"
                  ? "Melde dich im DKB Web-Banking an. Alle Daten werden sicher in Cloud Firestore gespeichert."
                  : "Erstelle dein persönliches Firebase-Banking-Konto mit automatischer Startkonfiguration."}
              </p>
            </div>

            {/* Mode Toggle */}
            <div className="mb-5 grid grid-cols-2 rounded-xl border border-line bg-canvas p-1 text-xs font-semibold dark:border-slate-700/70 dark:bg-slate-900/60">
              <button
                type="button"
                onClick={() => {
                  setAuthMode("signin");
                  setError("");
                }}
                className={`rounded-lg py-2 transition cursor-pointer ${
                  authMode === "signin"
                    ? "bg-white text-ink shadow-sm dark:bg-slate-800 dark:text-white"
                    : "text-muted hover:text-ink dark:text-slate-400 dark:hover:text-white"
                }`}
              >
                Anmelden
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthMode("register");
                  setError("");
                }}
                className={`rounded-lg py-2 transition cursor-pointer ${
                  authMode === "register"
                    ? "bg-white text-ink shadow-sm dark:bg-slate-800 dark:text-white"
                    : "text-muted hover:text-ink dark:text-slate-400 dark:hover:text-white"
                }`}
              >
                Neu registrieren
              </button>
            </div>

            {error ? (
              <div
                role="alert"
                className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300"
              >
                {error}
              </div>
            ) : null}

            <form onSubmit={handleSubmit} className="space-y-4">
              {authMode === "register" ? (
                <div>
                  <label
                    htmlFor="login-fullname"
                    className="mb-1.5 block text-sm font-semibold text-ink dark:text-slate-200"
                  >
                    Vollständiger Name
                  </label>
                  <input
                    id="login-fullname"
                    type="text"
                    autoComplete="name"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="z. B. Lena Bergmann"
                    className="dkb-input"
                  />
                </div>
              ) : null}

              <div>
                <label
                  htmlFor="login-email"
                  className="mb-1.5 block text-sm font-semibold text-ink dark:text-slate-200"
                >
                  E-Mail / Anmeldename
                </label>
                <input
                  id="login-email"
                  type="email"
                  autoComplete="username"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@beispiel.de"
                  className="dkb-input"
                  required
                />
              </div>

              <div>
                <label
                  htmlFor="login-pin"
                  className="mb-1.5 block text-sm font-semibold text-ink dark:text-slate-200"
                >
                  Passwort / PIN
                </label>
                <div className="relative">
                  <input
                    id="login-pin"
                    type={showPin ? "text" : "password"}
                    autoComplete={authMode === "register" ? "new-password" : "current-password"}
                    value={pin}
                    onChange={(e) => setPin(e.target.value)}
                    placeholder="••••••"
                    minLength={6}
                    className="dkb-input pr-11"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPin((s) => !s)}
                    aria-label={showPin ? "Passwort verbergen" : "Passwort anzeigen"}
                    className="absolute inset-y-0 right-0 flex items-center px-3 text-muted hover:text-ink dark:hover:text-white cursor-pointer"
                  >
                    {showPin ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting || googleSubmitting}
                className="dkb-btn-primary mt-2 h-12 w-full"
              >
                {submitting
                  ? "Wird geprüft …"
                  : authMode === "signin"
                    ? "Anmelden"
                    : "Konto erstellen"}
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>

            {/* Divider */}
            <div className="my-5 flex items-center gap-3 text-xs text-muted dark:text-slate-400">
              <span className="h-px flex-1 bg-line dark:bg-slate-800" />
              <span>oder</span>
              <span className="h-px flex-1 bg-line dark:bg-slate-800" />
            </div>

            <button
              type="button"
              disabled={submitting || googleSubmitting}
              onClick={() => void handleGoogleSignIn()}
              className="dkb-btn-secondary h-11 w-full justify-center gap-2.5"
            >
              <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="currentColor"
                  d="M21.35 11.1H12v2.98h5.37c-.23 1.48-1.69 4.35-5.37 4.35-3.23 0-5.87-2.67-5.87-5.93s2.64-5.93 5.87-5.93c1.84 0 3.07.78 3.77 1.45l2.57-2.48C16.7 4.02 14.56 3.1 12 3.1 6.97 3.1 2.9 7.17 2.9 12.2S6.97 21.3 12 21.3c6.93 0 9.15-4.86 9.15-7.38 0-.5-.05-.88-.12-1.26l.32-1.56Z"
                />
              </svg>
              {googleSubmitting ? "Google-Anmeldung …" : "Mit Google anmelden"}
            </button>

            {showOpenInBrowser ? (
              <div className="mt-4 rounded-xl border border-sky-200 bg-sky-50/70 p-3 text-center dark:border-sky-500/30 dark:bg-sky-500/10">
                <p className="text-xs text-muted dark:text-slate-300">
                  Eingebettete Vorschau erkannt oder Popup blockiert?
                </p>
                <a
                  href={standaloneUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-1.5 inline-flex items-center gap-1.5 text-xs font-semibold text-dkb hover:underline dark:text-sky-300"
                >
                  Open in Browser to Sign In
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </div>
            ) : null}

            {/* Info Card */}
            <div className="mt-6 rounded-2xl border border-line bg-canvas p-4 text-xs text-muted dark:border-slate-700/70 dark:bg-slate-900/50 dark:text-slate-400">
              <p className="font-semibold uppercase tracking-wide text-ink dark:text-slate-200">
                Firebase Authentication
              </p>
              <p className="mt-1.5 leading-5">
                Beim ersten Login werden deine persönlichen Startkonten (Girokonto, Tagesgeld,
                Gemeinschaftskonto, Visa Kreditkarte und Depot) automatisch in Cloud Firestore
                angelegt.
              </p>
            </div>
          </div>
        </section>

        {/* Feature / Security Column */}
        <section className="hidden space-y-6 lg:col-span-6 lg:block">
          <div className="rounded-3xl bg-gradient-to-br from-dkb-navy via-[#0e2a4f] to-[#0d5fa3] p-8 text-white shadow-xl sm:p-10">
            <p className="text-xs font-bold uppercase tracking-widest text-sky-300">
              DKB Web-Banking
            </p>
            <h2 className="mt-3 text-3xl font-bold leading-tight sm:text-4xl">
              Dein modernes Online-Banking.
            </h2>
            <p className="mt-4 text-sm leading-6 text-sky-100/90">
              Dieses Web-Banking-Erlebnis umfasst Finanzstatus, Echtzeit-Überweisung,
              Daueraufträge, Kartensteuerung, Depot-Orders, Postfach und 2FA-Freigabe —
              sicher gespeichert mit Firebase Authentication und Cloud Firestore.
            </p>

            <div className="mt-8 grid gap-4 sm:grid-cols-2">
              <div className="rounded-2xl bg-white/10 p-4 backdrop-blur-sm">
                <Smartphone className="h-5 w-5 text-sky-300" />
                <h3 className="mt-2.5 text-sm font-semibold">DKB-App Freigabe</h3>
                <p className="mt-1 text-xs leading-5 text-sky-100/80">
                  Simulierte 2-Faktor-Bestätigung für Login und Überweisungen ab 1.000 €.
                </p>
              </div>
              <div className="rounded-2xl bg-white/10 p-4 backdrop-blur-sm">
                <ShieldCheck className="h-5 w-5 text-emerald-300" />
                <h3 className="mt-2.5 text-sm font-semibold">Cloud Firestore Persistenz</h3>
                <p className="mt-1 text-xs leading-5 text-sky-100/80">
                  Konten, IBAN-Prüfung, Firebase Auth und Buchungen bleiben dauerhaft erhalten.
                </p>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-line bg-white px-4 py-5 text-center text-xs text-muted dark:border-slate-800 dark:bg-[#0a192e] dark:text-slate-400">
        DKB Online-Banking
      </footer>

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
