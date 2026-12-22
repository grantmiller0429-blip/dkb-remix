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
