import { useState, type FormEvent } from "react";
import {
  ArrowRight,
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
import { api, type LoginChallengeResponse } from "@/lib/api";

export function LoginPage() {
  const { darkMode, toggleDarkMode, setAuthenticatedUser, toast } = useApp();
  const [loginName, setLoginName] = useState("demo.dkb");
  const [pin, setPin] = useState("123456");
  const [showPin, setShowPin] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [challenge, setChallenge] = useState<LoginChallengeResponse | null>(null);
  const [approving, setApproving] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const res = await api.login(loginName.trim(), pin);
      if (res.status === "authenticated") {
        setAuthenticatedUser(res.user, res.token);
        toast(`Willkommen zurück, ${res.user.fullName.split(" ")[0]}!`);
      } else {
        setChallenge(res);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Anmeldung fehlgeschlagen.");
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
      if (res.status === "authenticated") {
        setAuthenticatedUser(res.user, res.token);
        toast(`Erfolgreich angemeldet, ${res.user.fullName.split(" ")[0]}!`);
      } else if (res.status === "rejected") {
        toast("Anmeldung wurde in der Demo-App abgelehnt.", "info");
      }
    } catch (err) {
      setChallenge(null);
      setError(err instanceof Error ? err.message : "Freigabe fehlgeschlagen.");
    } finally {
      setApproving(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-canvas dark:bg-[#071221]">
      {/* Header */}
      <header className="border-b border-line bg-white/90 backdrop-blur-md dark:border-slate-800/80 dark:bg-[#0a192e]/90">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 sm:px-6">
          <Wordmark showTagline />
          <div className="flex items-center gap-3">
            <span className="hidden items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1 text-xs font-medium text-amber-800 ring-1 ring-amber-200 dark:bg-amber-500/10 dark:text-amber-300 dark:ring-amber-500/30 sm:inline-flex">
              Demo-Prototyp · Kein echtes Konto
            </span>
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-muted dark:text-slate-400">
              <Lock className="h-3.5 w-3.5 text-emerald-500" />
              Sicherer Demo-Bereich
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
      <main className="mx-auto grid w-full max-w-6xl flex-1 items-center gap-10 px-4 py-10 sm:px-6 lg:grid-cols-12 lg:py-16">
        {/* Login Card */}
        <section className="lg:col-span-6">
          <div className="dkb-card mx-auto max-w-md p-7 sm:p-9">
            <div className="mb-6">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-dkb-soft px-3 py-1 text-xs font-semibold text-dkb dark:bg-sky-500/15 dark:text-sky-300">
                <Sparkles className="h-3.5 w-3.5" />
                Web-Banking 2026
              </span>
              <h1 className="mt-4 text-3xl font-bold tracking-tight text-ink dark:text-white">
                Anmelden
              </h1>
              <p className="mt-1.5 text-sm text-muted dark:text-slate-400">
                Melde dich im interaktiven DKB Demo-Banking an. Alle Daten werden lokal simuliert.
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

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="login-name"
                  className="mb-1.5 block text-sm font-semibold text-ink dark:text-slate-200"
                >
                  Anmeldename
                </label>
                <input
                  id="login-name"
                  type="text"
                  autoComplete="username"
                  value={loginName}
                  onChange={(e) => setLoginName(e.target.value)}
                  placeholder="z. B. demo.dkb"
                  className="dkb-input"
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
                    autoComplete="current-password"
                    value={pin}
                    onChange={(e) => setPin(e.target.value)}
                    placeholder="••••••"
                    className="dkb-input pr-11"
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
                disabled={submitting}
                className="dkb-btn-primary mt-2 h-12 w-full"
              >
                {submitting ? "Wird geprüft …" : "Anmelden"}
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>

            {/* Demo Credentials Hint */}
            <div className="mt-6 rounded-2xl border border-line bg-canvas p-4 dark:border-slate-700/70 dark:bg-slate-900/50">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted dark:text-slate-400">
                  Demo-Zugangsdaten
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setLoginName("demo.dkb");
                    setPin("123456");
                    setError("");
                  }}
                  className="text-xs font-semibold text-dkb hover:underline cursor-pointer"
                >
                  Ausfüllen
                </button>
              </div>
              <div className="mt-2 grid grid-cols-2 gap-2 text-xs">
                <div className="rounded-lg bg-white px-3 py-2 dark:bg-slate-800/80">
                  <span className="block text-muted dark:text-slate-400">Anmeldename</span>
                  <span className="font-mono font-semibold text-ink dark:text-white">demo.dkb</span>
                </div>
                <div className="rounded-lg bg-white px-3 py-2 dark:bg-slate-800/80">
                  <span className="block text-muted dark:text-slate-400">Passwort</span>
                  <span className="font-mono font-semibold text-ink dark:text-white">123456</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Feature / Security Column */}
        <section className="space-y-6 lg:col-span-6">
          <div className="rounded-3xl bg-gradient-to-br from-dkb-navy via-[#0e2a4f] to-[#0d5fa3] p-8 text-white shadow-xl sm:p-10">
            <p className="text-xs font-bold uppercase tracking-widest text-sky-300">
              Das kann Bank · Prototyp
            </p>
            <h2 className="mt-3 text-3xl font-bold leading-tight sm:text-4xl">
              Dein modernes Online-Banking mit echtem Demo-Backend.
            </h2>
            <p className="mt-4 text-sm leading-6 text-sky-100/90">
              Dieser Prototyp bildet das aktuelle DKB Web-Banking-Erlebnis inklusive
              Finanzstatus, Echtzeit-Überweisung, Daueraufträgen, Kartensteuerung,
              Depot-Orders, Postfach und 2FA-Freigabe nach – komplett lokal und ohne
              Verbindung zu echten Bankkonten.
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
                <h3 className="mt-2.5 text-sm font-semibold">Persistentes API-Backend</h3>
                <p className="mt-1 text-xs leading-5 text-sky-100/80">
                  Konten, IBAN-Prüfung, Scrypt-Hashing, Sessions und Buchungen bleiben erhalten.
                </p>
              </div>
            </div>
          </div>

          <div className="dkb-card p-5">
            <h3 className="text-sm font-semibold text-ink dark:text-white">
              Transparenz-Hinweis
            </h3>
            <p className="mt-1.5 text-xs leading-5 text-muted dark:text-slate-400">
              Bitte gib niemals echte Bankdaten, Passwörter oder PINs ein. Dieses Projekt ist ein
              unabhängiger Design- und Technik-Prototyp und steht in keiner Verbindung zur
              Deutschen Kreditbank AG.
            </p>
          </div>
        </section>
      </main>

      <footer className="border-t border-line bg-white px-4 py-5 text-center text-xs text-muted dark:border-slate-800 dark:bg-[#0a192e] dark:text-slate-400">
        DKB Remix Demo-Prototyp · Keine echte Banking-Sitzung · Daten jederzeit über „Reset“ zurücksetzbar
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
