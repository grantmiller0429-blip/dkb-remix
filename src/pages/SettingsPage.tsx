import { useState, type FormEvent } from "react";
import { RotateCcw, ShieldCheck } from "lucide-react";
import { useApp } from "@/context/AppContext";
import { api } from "@/lib/api";

export function SettingsPage() {
  const {
    user,
    darkMode,
    privacyMode,
    toggleDarkMode,
    togglePrivacyMode,
    resetDemo,
    refreshSession,
    toast,
  } = useApp();

  const [fullName, setFullName] = useState(user?.fullName ?? "");
  const [email, setEmail] = useState(user?.email ?? "");
  const [phone, setPhone] = useState(user?.phone ?? "");
  const [saving, setSaving] = useState(false);

  async function saveProfile(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await api.updateProfile({ fullName, email, phone });
      await refreshSession();
      toast("Profil gespeichert.");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Speichern fehlgeschlagen.", "error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* Profile Form */}
      <form onSubmit={saveProfile} className="dkb-card space-y-4 p-6 lg:col-span-7">
        <div>
          <h2 className="text-lg font-bold text-ink dark:text-white">Persönliche Daten</h2>
          <p className="text-xs text-muted dark:text-slate-400">
            Demo-Kundendaten · Aktivstatus seit {user?.customerSince}
          </p>
        </div>

        <div>
          <label className="mb-1 block text-sm font-semibold text-ink dark:text-slate-200">
            Vollständiger Name
          </label>
          <input
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className="dkb-input"
          />
        </div>
        <div>
          <label className="mb-1 block text-sm font-semibold text-ink dark:text-slate-200">
            E-Mail-Adresse
          </label>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="dkb-input"
          />
        </div>
        <div>
          <label className="mb-1 block text-sm font-semibold text-ink dark:text-slate-200">
            Mobilnummer
          </label>
          <input
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className="dkb-input"
          />
        </div>

        <button type="submit" disabled={saving} className="dkb-btn-primary">
          {saving ? "Speichern …" : "Änderungen speichern"}
        </button>
      </form>

      {/* Preferences & Security */}
      <div className="space-y-5 lg:col-span-5">
        <div className="dkb-card space-y-4 p-6">
          <h2 className="text-lg font-bold text-ink dark:text-white">Darstellung & Privatsphäre</h2>

          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-semibold text-ink dark:text-white">Dunkler Modus</p>
              <p className="text-xs text-muted dark:text-slate-400">Dark-Navy Oberfläche aktivieren</p>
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
              <p className="text-xs text-muted dark:text-slate-400">Kontostände standardmäßig verbergen</p>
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
            <ShieldCheck className="h-5 w-5" />
            <h2 className="text-base font-bold text-ink dark:text-white">Demo-Datenbank</h2>
          </div>
          <p className="text-xs leading-5 text-muted dark:text-slate-400">
            Alle Änderungen (Überweisungen, Kartenlimits, Depot-Orders, Postfach) werden lokal im
            Demo-Backend gespeichert. Setze den Zustand jederzeit auf die Ausgangsdaten zurück.
          </p>
          <button
            type="button"
            onClick={() => void resetDemo()}
            className="dkb-btn-secondary w-full"
          >
            <RotateCcw className="h-4 w-4" />
            Demo-Daten zurücksetzen
          </button>
        </div>
      </div>
    </div>
  );
}
