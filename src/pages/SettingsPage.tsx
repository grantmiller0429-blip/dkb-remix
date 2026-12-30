import { useState, type FormEvent } from "react";
import { AlertCircle, Eye, EyeOff, KeyRound, Lock, RotateCcw, ShieldCheck } from "lucide-react";
import { useApp } from "@/context/AppContext";
import { api } from "@/lib/api";
import { formatUserError } from "@/lib/format";
import {
  isValidPasscodeFormat,
  PASSCODE_MAX_LENGTH,
  PASSCODE_MIN_LENGTH,
} from "@/lib/passcode";

export function SettingsPage() {
  const {
    user,
    darkMode,
    privacyMode,
    toggleDarkMode,
    togglePrivacyMode,
    refreshSession,
    toast,
  } = useApp();

  const [fullName, setFullName] = useState(user?.fullName ?? "");
  const [email, setEmail] = useState(user?.email ?? "");
  const [phone, setPhone] = useState(user?.phone ?? "");
  const [saving, setSaving] = useState(false);

  // Transaction Passcode management
  const [hasPasscode, setHasPasscode] = useState(() => api.hasTransactionPasscode());
  const [currentPasscode, setCurrentPasscode] = useState("");
  const [newPasscode, setNewPasscode] = useState("");
  const [confirmPasscode, setConfirmPasscode] = useState("");
  const [showPasscodes, setShowPasscodes] = useState(false);
  const [passcodeSaving, setPasscodeSaving] = useState(false);
  const [passcodeError, setPasscodeError] = useState("");
  const [confirmingReset, setConfirmingReset] = useState(false);

  function sanitizeDigits(raw: string): string {
    return raw.replace(/\D/g, "").slice(0, PASSCODE_MAX_LENGTH);
  }

  async function saveProfile(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await api.updateProfile({ fullName, email, phone });
      await refreshSession();
      toast("Profil gespeichert.");
    } catch (err) {
      toast(formatUserError(err, "Speichern fehlgeschlagen."), "error");
    } finally {
      setSaving(false);
    }
  }

  async function savePasscode(e: FormEvent) {
    e.preventDefault();
    setPasscodeError("");

    if (hasPasscode && !isValidPasscodeFormat(currentPasscode)) {
      setPasscodeError("Bitte den aktuellen Transaktions-Passcode eingeben.");
      return;
    }
    if (!isValidPasscodeFormat(newPasscode)) {
      setPasscodeError(
        `Der neue Passcode muss aus ${PASSCODE_MIN_LENGTH} bis ${PASSCODE_MAX_LENGTH} Ziffern bestehen.`
      );
      return;
    }
    if (newPasscode !== confirmPasscode) {
      setPasscodeError("Die beiden neuen Passcodes stimmen nicht überein.");
      return;
    }

    setPasscodeSaving(true);
    try {
      if (hasPasscode) {
        await api.changeTransactionPasscode(currentPasscode, newPasscode);
        toast("Transaktions-Passcode geändert.");
      } else {
        await api.setTransactionPasscode(newPasscode);
        setHasPasscode(true);
        toast("Transaktions-Passcode eingerichtet.");
      }
      setCurrentPasscode("");
      setNewPasscode("");
      setConfirmPasscode("");
      setConfirmingReset(false);
    } catch (err) {
      setPasscodeError(formatUserError(err, "Passcode konnte nicht gespeichert werden."));
    } finally {
      setPasscodeSaving(false);
    }
  }

  function handleResetPasscode() {
    api.resetTransactionPasscode();
    setHasPasscode(false);
    setCurrentPasscode("");
    setNewPasscode("");
    setConfirmPasscode("");
    setPasscodeError("");
    setConfirmingReset(false);
    toast("Transaktions-Passcode zurückgesetzt. Bitte neuen Passcode festlegen.", "info");
  }

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* Left column: Profile & Transaction Passcode */}
      <div className="space-y-6 lg:col-span-7">
        {/* Profile Form */}
        <form method="post" onSubmit={saveProfile} className="dkb-card space-y-4 p-6">
          <div>
            <h2 className="text-lg font-bold text-ink dark:text-white">Persönliche Daten</h2>
            <p className="text-xs text-muted dark:text-slate-400">
              Kundendaten · Aktivstatus seit {user?.customerSince}
            </p>
          </div>

          <div>
            <label
              htmlFor="settings-fullname"
              className="mb-1 block text-sm font-semibold text-ink dark:text-slate-200"
            >
              Vollständiger Name
            </label>
            <input
              id="settings-fullname"
              name="fullName"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="dkb-input"
            />
          </div>
          <div>
            <label
              htmlFor="settings-email"
              className="mb-1 block text-sm font-semibold text-ink dark:text-slate-200"
            >
              E-Mail-Adresse
            </label>
            <input
              id="settings-email"
              name="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="dkb-input"
            />
          </div>
          <div>
            <label
              htmlFor="settings-phone"
              className="mb-1 block text-sm font-semibold text-ink dark:text-slate-200"
            >
              Mobilnummer
            </label>
            <input
              id="settings-phone"
              name="phone"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="dkb-input"
            />
          </div>

          <button type="submit" disabled={saving} className="dkb-btn-primary">
            {saving ? "Speichern …" : "Änderungen speichern"}
          </button>
        </form>

        {/* Transaction Passcode Form */}
        <form method="post" onSubmit={savePasscode} className="dkb-card space-y-4 p-6">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-dkb-soft text-dkb dark:bg-sky-500/15 dark:text-sky-400">
                <KeyRound className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-ink dark:text-white">
                  Transaktions-Passcode
                </h2>
                <p className="text-xs text-muted dark:text-slate-400">
                  Wird vor jeder Überweisung, Umbuchung, Depot-Order und Dauerauftrag abgefragt
                </p>
              </div>
            </div>
            <span
              className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold ${
                hasPasscode
                  ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"
                  : "bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300"
              }`}
            >
              {hasPasscode ? "Aktiv" : "Nicht eingerichtet"}
            </span>
          </div>

          {passcodeError ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{passcodeError}</span>
            </div>
          ) : null}

          {hasPasscode ? (
            <div>
              <label
                htmlFor="settings-current-passcode"
                className="mb-1 block text-sm font-semibold text-ink dark:text-slate-200"
              >
                Aktueller Passcode
              </label>
              <input
                id="settings-current-passcode"
                name="currentPasscode"
                type={showPasscodes ? "text" : "password"}
                inputMode="numeric"
                autoComplete="current-password"
                maxLength={PASSCODE_MAX_LENGTH}
                pattern="\d{4,6}"
                value={currentPasscode}
                onChange={(e) => {
                  setCurrentPasscode(sanitizeDigits(e.target.value));
                  if (passcodeError) setPasscodeError("");
                }}
                placeholder="••••••"
                className="dkb-input font-mono tracking-[0.25em]"
                required
              />
            </div>
          ) : null}

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="settings-new-passcode"
                className="mb-1 block text-sm font-semibold text-ink dark:text-slate-200"
              >
                {hasPasscode ? "Neuer Passcode" : "Passcode (4–6 Ziffern)"}
              </label>
              <div className="relative">
                <input
                  id="settings-new-passcode"
                  name="newPasscode"
                  type={showPasscodes ? "text" : "password"}
                  inputMode="numeric"
                  autoComplete="new-password"
                  minLength={PASSCODE_MIN_LENGTH}
                  maxLength={PASSCODE_MAX_LENGTH}
                  pattern="\d{4,6}"
                  value={newPasscode}
                  onChange={(e) => {
                    setNewPasscode(sanitizeDigits(e.target.value));
                    if (passcodeError) setPasscodeError("");
                  }}
                  placeholder="••••••"
                  className="dkb-input pr-11 font-mono tracking-[0.25em]"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPasscodes((s) => !s)}
                  aria-pressed={showPasscodes}
                  aria-label={showPasscodes ? "Passcodes verbergen" : "Passcodes anzeigen"}
                  className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-muted hover:text-ink dark:hover:text-white cursor-pointer"
                >
                  {showPasscodes ? (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            <div>
              <label
                htmlFor="settings-confirm-passcode"
                className="mb-1 block text-sm font-semibold text-ink dark:text-slate-200"
              >
                Passcode bestätigen
              </label>
              <input
                id="settings-confirm-passcode"
                name="confirmPasscode"
                type={showPasscodes ? "text" : "password"}
                inputMode="numeric"
                autoComplete="new-password"
                minLength={PASSCODE_MIN_LENGTH}
                maxLength={PASSCODE_MAX_LENGTH}
                pattern="\d{4,6}"
                value={confirmPasscode}
                onChange={(e) => {
                  setConfirmPasscode(sanitizeDigits(e.target.value));
                  if (passcodeError) setPasscodeError("");
                }}
                placeholder="••••••"
                className="dkb-input font-mono tracking-[0.25em]"
                required
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <button type="submit" disabled={passcodeSaving} className="dkb-btn-primary">
              <Lock className="h-4 w-4" aria-hidden="true" />
              {passcodeSaving
                ? "Wird gespeichert …"
                : hasPasscode
                  ? "Passcode ändern"
                  : "Passcode festlegen"}
            </button>

            {hasPasscode ? (
              confirmingReset ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleResetPasscode}
                    className="rounded-xl bg-red-600 px-3 py-2 text-xs font-semibold text-white hover:bg-red-700 cursor-pointer"
                  >
                    Wirklich zurücksetzen
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmingReset(false)}
                    className="dkb-btn-secondary !py-2 !text-xs"
                  >
                    Abbrechen
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmingReset(true)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted hover:text-red-600 dark:text-slate-400 dark:hover:text-red-400 cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  Passcode zurücksetzen
                </button>
              )
            ) : null}
          </div>
        </form>
      </div>

      {/* Preferences & Security */}
      <div className="space-y-5 lg:col-span-5">
        <div className="dkb-card space-y-4 p-6">
          <h2 className="text-lg font-bold text-ink dark:text-white">Darstellung & Privatsphäre</h2>

          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-semibold text-ink dark:text-white">Dunkler Modus</p>
              <p className="text-xs text-muted dark:text-slate-400">
                Dark-Navy Oberfläche aktivieren
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={darkMode}
              onClick={toggleDarkMode}
              className={`relative inline-flex h-6 w-11 items-center rounded-full transition cursor-pointer ${
                darkMode ? "bg-dkb" : "bg-slate-300 dark:bg-slate-700"
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition ${
                  darkMode ? "translate-x-6" : "translate-x-1"
                }`}
              />
            </button>
          </div>

          <div className="flex items-center justify-between border-t border-line pt-4 dark:border-slate-800">
            <div>
              <p className="text-sm font-semibold text-ink dark:text-white">Diskretionsmodus</p>
              <p className="text-xs text-muted dark:text-slate-400">
                Kontostände standardmäßig verbergen
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={privacyMode}
              onClick={togglePrivacyMode}
              className={`relative inline-flex h-6 w-11 items-center rounded-full transition cursor-pointer ${
                privacyMode ? "bg-dkb" : "bg-slate-300 dark:bg-slate-700"
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition ${
                  privacyMode ? "translate-x-6" : "translate-x-1"
                }`}
              />
            </button>
          </div>
        </div>

        <div className="dkb-card space-y-3 p-6">
          <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400">
            <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            <h2 className="text-base font-bold text-ink dark:text-white">Cloud Firestore</h2>
          </div>
          <p className="text-xs leading-5 text-muted dark:text-slate-400">
            Alle Änderungen (Überweisungen, Kartenlimits, Daueraufträge, Depot-Orders, Postfach)
            werden sicher in deinem persönlichen Cloud Firestore Bereich gespeichert.
          </p>
        </div>
      </div>
    </div>
  );
}
