import type { TransactionCategory } from "@shared/types";

export function formatCurrency(value: number, privacy = false): string {
  if (privacy) return "••••• €";
  return new Intl.NumberFormat("de-DE", {
    style: "currency",
    currency: "EUR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

export function formatSignedCurrency(value: number, privacy = false): string {
  if (privacy) return "••••• €";
  const formatted = new Intl.NumberFormat("de-DE", {
    style: "currency",
    currency: "EUR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Math.abs(value));
  if (value > 0) return `+${formatted}`;
  if (value < 0) return `−${formatted}`;
  return formatted;
}

export function formatDateDe(iso: string): string {
  const parts = iso.slice(0, 10).split("-");
  if (parts.length !== 3) return iso;
  return `${parts[2]}.${parts[1]}.${parts[0]}`;
}

export function formatPercent(value: number): string {
  const sign = value > 0 ? "+" : "";
  return `${sign}${value.toFixed(2).replace(".", ",")} %`;
}

/**
 * Parses German ("1.250,50", "1.000", "250,00 €") and international ("1250.50") numeric input.
 */
export function parseLocaleAmount(
  raw: string,
  options: { allowThousandsDot?: boolean } = {}
): number {
  const { allowThousandsDot = true } = options;
  const cleaned = raw.replace(/[€\s\u00A0]/g, "").replace(/EUR/gi, "").trim();
  if (!cleaned) return Number.NaN;

  const hasComma = cleaned.includes(",");
  const hasDot = cleaned.includes(".");

  if (hasComma && hasDot) {
    // Whichever separator appears last is the decimal mark
    if (cleaned.lastIndexOf(",") > cleaned.lastIndexOf(".")) {
      const normalized = cleaned.replace(/\./g, "").replace(",", ".");
      return /^\d+(\.\d+)?$/.test(normalized) ? Number(normalized) : Number.NaN;
    }
    const normalized = cleaned.replace(/,/g, "");
    return /^\d+(\.\d+)?$/.test(normalized) ? Number(normalized) : Number.NaN;
  }

  if (hasComma) {
    const parts = cleaned.split(",");
    if (parts.length !== 2) return Number.NaN;
    const normalized = `${parts[0]}.${parts[1]}`;
    return /^\d+(\.\d+)?$/.test(normalized) ? Number(normalized) : Number.NaN;
  }

  if (hasDot && allowThousandsDot && /^[1-9]\d{0,2}(\.\d{3})+$/.test(cleaned)) {
    return Number(cleaned.replace(/\./g, ""));
  }

  return /^\d+(\.\d+)?$/.test(cleaned) ? Number(cleaned) : Number.NaN;
}

/**
 * Converts ApiError or stringified Firestore error payloads into readable user messages.
 */
export function formatUserError(err: unknown, fallback: string): string {
  if (!(err instanceof Error)) return fallback;
  const msg = err.message?.trim();
  if (!msg) return fallback;

  if (msg.startsWith("{") && msg.endsWith("}")) {
    try {
      const parsed = JSON.parse(msg) as { error?: string };
      const inner = parsed.error ?? "";
      if (/permission-denied|missing or insufficient permissions/i.test(inner)) {
        return "Auftrag konnte nicht gespeichert werden (Berechtigung oder Datenformat abgelehnt).";
      }
      if (/unavailable|network|offline/i.test(inner)) {
        return "Verbindung zu Cloud Firestore unterbrochen. Bitte erneut versuchen.";
      }
      if (inner) return inner;
    } catch {
      // fall through
    }
  }
  return msg;
}

export const CATEGORY_LABELS: Record<TransactionCategory, string> = {
  gehalt: "Gehalt",
  wohnen: "Wohnen & Energie",
  lebensmittel: "Lebensmittel",
  mobilität: "Mobilität",
  freizeit: "Reise & Freizeit",
  shopping: "Shopping",
  gesundheit: "Gesundheit",
  zinsen: "Zinsen",
  umbuchung: "Umbuchung",
  investment: "Depot & Sparen",
  abos: "Abos & Medien",
  sonstiges: "Sonstiges",
};

export const CATEGORY_COLORS: Record<TransactionCategory, string> = {
  gehalt: "#0d9468",
  wohnen: "#148dea",
  lebensmittel: "#f59e0b",
  mobilität: "#6366f1",
  freizeit: "#ec4899",
  shopping: "#8b5cf6",
  gesundheit: "#14b8a6",
  zinsen: "#059669",
  umbuchung: "#64748b",
  investment: "#0ea5e9",
  abos: "#f97316",
  sonstiges: "#94a3b8",
};
