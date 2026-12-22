import { useEffect, useState } from "react";
import { ShieldCheck, Smartphone, X } from "lucide-react";

interface TwoFactorModalProps {
  open: boolean;
  summary: string;
  verificationCode: string;
  expiresAt: number;
  loading?: boolean;
  onApprove: () => void;
  onReject: () => void;
}

export function TwoFactorModal({
  open,
  summary,
  verificationCode,
  expiresAt,
  loading = false,
  onApprove,
  onReject,
}: TwoFactorModalProps) {
  const [secondsLeft, setSecondsLeft] = useState(0);

  useEffect(() => {
    if (!open) return;
    const update = () => {
      setSecondsLeft(Math.max(0, Math.floor((expiresAt - Date.now()) / 1000)));
    };
    update();
    const id = window.setInterval(update, 1000);
    return () => window.clearInterval(id);
  }, [open, expiresAt]);

  if (!open) return null;

  const mins = Math.floor(secondsLeft / 60);
  const secs = String(secondsLeft % 60).padStart(2, "0");

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
      <div className="dkb-card animate-fade-in w-full max-w-md p-6 sm:p-7">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-dkb-soft text-dkb dark:bg-sky-500/15 dark:text-sky-400">
              <Smartphone className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-ink dark:text-white">
                Freigabe in der DKB-App
              </h2>
              <p className="text-xs text-muted dark:text-slate-400">
                Simulierte 2-Faktor-Bestätigung (SCA)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onReject}
            aria-label="Schließen"
            className="rounded-lg p-1.5 text-muted hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-5 rounded-2xl border border-line bg-canvas p-4 dark:border-slate-700/70 dark:bg-slate-900/60">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted dark:text-slate-400">
            Auftrag
          </p>
          <p className="mt-1 text-sm font-medium text-ink dark:text-slate-100">{summary}</p>
          <div className="mt-4 flex items-center justify-between border-t border-line pt-3 dark:border-slate-700/70">
            <span className="text-xs text-muted dark:text-slate-400">Prüfnummer</span>
            <span className="tabular-nums rounded-lg bg-dkb px-3 py-1 text-lg font-extrabold tracking-widest text-white">
              {verificationCode}
            </span>
          </div>
        </div>

        <div className="mt-4 flex items-center justify-between text-xs text-muted dark:text-slate-400">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="h-4 w-4 text-emerald-500" />
            Demo-Modus: keine echte Push-Nachricht
          </span>
          <span className="tabular-nums font-medium">
            Gültig: {mins}:{secs}
          </span>
        </div>

        <div className="mt-6 flex flex-col gap-2.5 sm:flex-row-reverse">
          <button
            type="button"
            disabled={loading || secondsLeft === 0}
            onClick={onApprove}
            className="dkb-btn-primary w-full sm:flex-1"
          >
            {loading ? "Wird bestätigt …" : "In der Demo-App freigeben"}
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={onReject}
            className="dkb-btn-secondary w-full sm:w-auto"
          >
            Ablehnen
          </button>
        </div>
      </div>
    </div>
  );
}
