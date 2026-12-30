import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { AlertCircle, Eye, EyeOff, KeyRound, Lock, ShieldCheck, X } from "lucide-react";
import { auth } from "@/lib/firebase";
import { formatCurrency, formatUserError } from "@/lib/format";
import {
  getPasscodeLockoutRemainingSeconds,
  hasTransactionPasscode,
  isValidPasscodeFormat,
  PASSCODE_MAX_LENGTH,
  PASSCODE_MIN_LENGTH,
  setTransactionPasscode,
} from "@/lib/passcode";

export interface TransactionPreviewDetail {
  label: string;
  value: string;
  mono?: boolean;
}

export interface TransactionPreview {
  title: string;
  subtitle?: string;
  amount: number;
  details: TransactionPreviewDetail[];
  scaCode?: string;
}

interface TransactionPasscodeModalProps {
  open: boolean;
  preview: TransactionPreview | null;
  confirmLabel?: string;
  onConfirm: (passcode: string) => Promise<void>;
  onCancel: () => void;
}

export function TransactionPasscodeModal({
  open,
  preview,
  confirmLabel,
  onConfirm,
  onCancel,
}: TransactionPasscodeModalProps) {
  const uid = auth.currentUser?.uid ?? "";
  const dialogRef = useRef<HTMLDialogElement>(null);
  const passcodeInputRef = useRef<HTMLInputElement>(null);
  const confirmInputRef = useRef<HTMLInputElement>(null);

  const headingId = useId();
  const passcodeId = useId();
  const confirmId = useId();
  const hintId = useId();
  const errorId = useId();

  const [isSetupMode, setIsSetupMode] = useState(false);
  const [passcode, setPasscode] = useState("");
  const [confirmPasscode, setConfirmPasscode] = useState("");
  const [showPasscode, setShowPasscode] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [lockoutSeconds, setLockoutSeconds] = useState(0);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && preview) {
      const configured = Boolean(uid && hasTransactionPasscode(uid));
      setIsSetupMode(!configured);
      setPasscode("");
      setConfirmPasscode("");
      setShowPasscode(false);
      setError("");
      setSubmitting(false);
      setLockoutSeconds(uid ? getPasscodeLockoutRemainingSeconds(uid) : 0);

      if (!dialog.open) {
        dialog.showModal();
      }
      requestAnimationFrame(() => {
        passcodeInputRef.current?.focus();
      });
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open, preview, uid]);

  useEffect(() => {
    if (!open || lockoutSeconds <= 0 || !uid) return;
    const timer = window.setInterval(() => {
      const next = getPasscodeLockoutRemainingSeconds(uid);
      setLockoutSeconds(next);
      if (next <= 0) {
        setError("");
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [open, lockoutSeconds, uid]);

  function handleDialogCancel(e: React.SyntheticEvent<HTMLDialogElement>) {
    e.preventDefault();
    if (!submitting) {
      onCancel();
    }
  }

  function sanitizeNumericInput(raw: string): string {
    return raw.replace(/\D/g, "").slice(0, PASSCODE_MAX_LENGTH);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (submitting || !preview) return;
    setError("");

    const remainingLock = uid ? getPasscodeLockoutRemainingSeconds(uid) : 0;
    if (!isSetupMode && remainingLock > 0) {
      setLockoutSeconds(remainingLock);
      setError(`Zu viele Fehlversuche. Bitte warte ${remainingLock} Sekunden.`);
      return;
    }

    const cleanCode = passcode.trim();
    if (!isValidPasscodeFormat(cleanCode)) {
      setError(
        `Bitte einen ${PASSCODE_MIN_LENGTH}- bis ${PASSCODE_MAX_LENGTH}-stelligen numerischen Passcode eingeben.`
      );
      passcodeInputRef.current?.focus();
      return;
    }

    if (isSetupMode) {
      const cleanConfirm = confirmPasscode.trim();
      if (cleanCode !== cleanConfirm) {
        setError("Die beiden Passcodes stimmen nicht überein.");
        confirmInputRef.current?.focus();
        return;
      }
    }

    setSubmitting(true);
    try {
      if (isSetupMode) {
        await setTransactionPasscode(uid, cleanCode);
        setIsSetupMode(false);
      }
      await onConfirm(cleanCode);
    } catch (err) {
      const nextLock = uid ? getPasscodeLockoutRemainingSeconds(uid) : 0;
      if (nextLock > 0) setLockoutSeconds(nextLock);
      setError(formatUserError(err, "Transaktions-Passcode konnte nicht bestätigt werden."));
      setPasscode("");
      setConfirmPasscode("");
      requestAnimationFrame(() => {
        passcodeInputRef.current?.focus();
      });
    } finally {
      setSubmitting(false);
    }
  }

  const formattedAmount = preview ? formatCurrency(preview.amount) : "";
  const buttonText = submitting
    ? "Wird ausgeführt …"
    : isSetupMode
      ? `Passcode speichern & ausführen (${formattedAmount})`
      : confirmLabel ?? `Mit Passcode freigeben (${formattedAmount})`;

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={headingId}
      onCancel={handleDialogCancel}
      className="w-full max-w-md text-ink dark:text-white"
    >
      {preview ? (
        <div className="dkb-card animate-fade-in max-h-[calc(100dvh-2rem)] overflow-y-auto p-6 sm:p-7">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-dkb-soft text-dkb dark:bg-sky-500/15 dark:text-sky-400">
                {isSetupMode ? (
                  <KeyRound className="h-5 w-5" aria-hidden="true" />
                ) : (
                  <Lock className="h-5 w-5" aria-hidden="true" />
                )}
              </div>
              <div>
                <h1 id={headingId} className="text-lg font-bold text-ink dark:text-white">
                  {isSetupMode ? "Transaktions-Passcode festlegen" : "Transaktion bestätigen"}
                </h1>
                <p className="text-xs text-muted dark:text-slate-400">
                  {isSetupMode
                    ? "Einmalige Einrichtung für deine Aufträge"
                    : "Passcode erforderlich vor Ausführung"}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onCancel}
              disabled={submitting}
              aria-label="Dialog schließen"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-muted hover:bg-slate-100 disabled:opacity-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>

          {/* Transaction Summary */}
          <div className="mt-5 rounded-2xl border border-line bg-canvas p-4 dark:border-slate-700/70 dark:bg-slate-900/60">
            <div className="flex items-baseline justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted dark:text-slate-400">
                  {preview.title}
                </p>
                {preview.subtitle ? (
                  <p className="mt-0.5 text-xs text-muted dark:text-slate-400">{preview.subtitle}</p>
                ) : null}
              </div>
              <p className="tabular-nums shrink-0 text-xl font-extrabold text-ink dark:text-white">
                {formattedAmount}
              </p>
            </div>

            {preview.details.length > 0 ? (
              <dl className="mt-3 space-y-1.5 border-t border-line pt-3 text-xs dark:border-slate-700/70">
                {preview.details.map((item) => (
                  <div key={item.label} className="flex items-start justify-between gap-3">
                    <dt className="shrink-0 text-muted dark:text-slate-400">{item.label}</dt>
                    <dd
                      className={`text-right font-semibold text-ink dark:text-slate-100 break-all ${
                        item.mono ? "font-mono text-[11px]" : ""
                      }`}
                    >
                      {item.value}
                    </dd>
                  </div>
                ))}
              </dl>
            ) : null}

            {preview.scaCode ? (
              <div className="mt-3 flex items-center justify-between border-t border-line pt-3 dark:border-slate-700/70">
                <span className="inline-flex items-center gap-1.5 text-xs text-muted dark:text-slate-400">
                  <ShieldCheck className="h-4 w-4 text-emerald-500" aria-hidden="true" />
                  DKB-App Prüfnummer (SCA)
                </span>
                <span className="tabular-nums rounded-lg bg-dkb px-2.5 py-0.5 text-sm font-extrabold tracking-widest text-white">
                  {preview.scaCode}
                </span>
              </div>
            ) : null}
          </div>

          <form method="post" onSubmit={handleSubmit} className="mt-5 space-y-4">
            {isSetupMode ? (
              <p className="rounded-xl border border-sky-200 bg-sky-50/70 px-3.5 py-2.5 text-xs leading-5 text-sky-900 dark:border-sky-500/30 dark:bg-sky-500/10 dark:text-sky-200">
                Lege einmalig deinen 4- bis 6-stelligen Transaktions-Passcode fest. Ohne diesen
                Passcode kann künftig keine Transaktion ausgeführt werden.
              </p>
            ) : null}

            {error ? (
              <div
                id={errorId}
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{error}</span>
              </div>
            ) : null}

            <div>
              <label
                htmlFor={passcodeId}
                className="mb-1.5 block text-sm font-semibold text-ink dark:text-slate-200"
              >
                {isSetupMode ? "Neuer Transaktions-Passcode" : "Transaktions-Passcode"}
              </label>
              <div className="relative">
                <input
                  ref={passcodeInputRef}
                  id={passcodeId}
                  name="transactionPasscode"
                  type={showPasscode ? "text" : "password"}
                  inputMode="numeric"
                  autoComplete={isSetupMode ? "new-password" : "one-time-code"}
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  enterKeyHint={isSetupMode ? "next" : "done"}
                  minLength={PASSCODE_MIN_LENGTH}
                  maxLength={PASSCODE_MAX_LENGTH}
                  pattern="\d{4,6}"
                  value={passcode}
                  disabled={submitting || (!isSetupMode && lockoutSeconds > 0)}
                  onChange={(e) => {
                    setPasscode(sanitizeNumericInput(e.target.value));
                    if (error) setError("");
                  }}
                  placeholder="••••••"
                  aria-invalid={Boolean(error)}
                  aria-describedby={error ? `${hintId} ${errorId}` : hintId}
                  className="dkb-input min-h-12 pr-12 text-center font-mono text-lg tracking-[0.35em]"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPasscode((s) => !s)}
                  aria-pressed={showPasscode}
                  aria-label={showPasscode ? "Passcode verbergen" : "Passcode anzeigen"}
                  className="absolute inset-y-0 right-0 flex min-w-12 items-center justify-center px-3 text-muted hover:text-ink dark:hover:text-white cursor-pointer"
                >
                  {showPasscode ? (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>
              <p id={hintId} className="mt-1 text-xs text-muted dark:text-slate-400">
                4 bis 6 Ziffern · jederzeit änderbar unter Einstellungen
              </p>
            </div>

            {isSetupMode ? (
              <div>
                <label
                  htmlFor={confirmId}
                  className="mb-1.5 block text-sm font-semibold text-ink dark:text-slate-200"
                >
                  Transaktions-Passcode bestätigen
                </label>
                <input
                  ref={confirmInputRef}
                  id={confirmId}
                  name="confirmTransactionPasscode"
                  type={showPasscode ? "text" : "password"}
                  inputMode="numeric"
                  autoComplete="new-password"
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  enterKeyHint="done"
                  minLength={PASSCODE_MIN_LENGTH}
                  maxLength={PASSCODE_MAX_LENGTH}
                  pattern="\d{4,6}"
                  value={confirmPasscode}
                  disabled={submitting}
                  onChange={(e) => {
                    setConfirmPasscode(sanitizeNumericInput(e.target.value));
                    if (error) setError("");
                  }}
                  placeholder="••••••"
                  aria-invalid={Boolean(error)}
                  aria-describedby={error ? errorId : undefined}
                  className="dkb-input min-h-12 text-center font-mono text-lg tracking-[0.35em]"
                  required
                />
              </div>
            ) : null}

            <div className="flex flex-col gap-2.5 pt-1 sm:flex-row-reverse">
              <button
                type="submit"
                disabled={submitting || (!isSetupMode && lockoutSeconds > 0)}
                className="dkb-btn-primary min-h-12 w-full sm:flex-1"
              >
                {buttonText}
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={onCancel}
                className="dkb-btn-secondary min-h-12 w-full sm:w-auto"
              >
                Abbrechen
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </dialog>
  );
}
