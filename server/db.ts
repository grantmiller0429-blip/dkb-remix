import crypto from "node:crypto";
import type {
  Account,
  Card,
  DepotHolding,
  DepotOrder,
  MailboxMessage,
  PendingChallenge,
  SavedRecipient,
  StandingOrder,
  Transaction,
  UserProfile,
} from "../shared/types.ts";

export interface StoredUser extends UserProfile {
  passwordSalt: string;
  passwordHash: string;
}

export interface StoredSession {
  tokenHash: string;
  userId: string;
  createdAt: number;
  expiresAt: number;
}

export interface BankingDatabase {
  version: number;
  seededAt: string;
  users: StoredUser[];
  sessions: StoredSession[];
  challenges: PendingChallenge[];
  accounts: Account[];
  transactions: Transaction[];
  cards: Card[];
  standingOrders: StandingOrder[];
  holdings: DepotHolding[];
  depotOrders: DepotOrder[];
  messages: MailboxMessage[];
  savedRecipients: SavedRecipient[];
}

export const ACCOUNT_LOGIN_NAME = "kunde.dkb";
export const ACCOUNT_PIN = "123456";
export const SECOND_ACCOUNT_LOGIN_NAME = "kunde2.dkb";
export const SECOND_ACCOUNT_PIN = "f1gL2OBNUjvaM7";

export function hashPassword(password: string, salt?: string): { salt: string; hash: string } {
  const actualSalt = salt ?? crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, actualSalt, 32).toString("hex");
  return { salt: actualSalt, hash };
}

export function verifyPassword(password: string, salt: string, expectedHash: string): boolean {
  const computed = crypto.scryptSync(password, salt, 32);
  const expected = Buffer.from(expectedHash, "hex");
  if (computed.length !== expected.length) return false;
  return crypto.timingSafeEqual(computed, expected);
}

export function createSeedDatabase(): BankingDatabase {
  const { salt, hash } = hashPassword(ACCOUNT_PIN);
  const { salt: secondSalt, hash: secondHash } = hashPassword(SECOND_ACCOUNT_PIN);
  const userId = "usr-bank-1";
  const secondUserId = "usr-bank-2";

  const user: StoredUser = {
    id: userId,
    loginName: ACCOUNT_LOGIN_NAME,
    fullName: "Lena Bergmann",
    email: "lena.bergmann@example.de",
    phone: "+49 170 •••• 482",
    customerSince: "2021-04-12",
    tier: "Aktivstatus",
    passwordSalt: salt,
    passwordHash: hash,
    preferences: {
      darkMode: false,
      privacyMode: false,
      pushTransactions: true,
      pushSecurity: true,
      pushOffers: false,
      language: "de",
    },
  };

  const secondUser: StoredUser = {
    id: secondUserId,
    loginName: SECOND_ACCOUNT_LOGIN_NAME,
    fullName: "Mara Beispiel",
    email: "mara.beispiel@example.de",
    phone: "+49 170 •••• 321",
    customerSince: "2022-06-15",
    tier: "Standard",
    passwordSalt: secondSalt,
    passwordHash: secondHash,
    preferences: {
      darkMode: false,
      privacyMode: false,
      pushTransactions: true,
      pushSecurity: true,
      pushOffers: false,
      language: "de",
    },
  };

  const accounts: Account[] = [
    {
      id: "acc-giro",
      userId,
      name: "Girokonto",
      productName: "DKB Girokonto",
      type: "checking",
      iban: "DE89 1203 0000 1048 2917 01",
      bic: "BYLADEM1001",
      balance: 6842.37,
      availableBalance: 8842.37,
      currency: "EUR",
      overdraftLimit: 2000,
      status: "active",
      color: "sky",
    },
    {
      id: "acc-tagesgeld",
      userId,
      name: "Tagesgeld",
      productName: "DKB Tagesgeldkonto",
      type: "savings",
      iban: "DE44 1203 0000 1092 8411 02",
      bic: "BYLADEM1001",
      balance: 18450.0,
      availableBalance: 18450.0,
      currency: "EUR",
      interestRate: 1.75,
      status: "active",
      color: "teal",
    },
    {
      id: "acc-joint",
      userId,
      name: "Haushalt & Reise",
      productName: "DKB Gemeinschaftskonto",
      type: "joint",
      iban: "DE12 1203 0000 1077 5309 03",
      bic: "BYLADEM1001",
      balance: 2318.92,
      availableBalance: 2318.92,
      currency: "EUR",
      status: "active",
      color: "navy",
    },
    {
      id: "acc-credit",
      userId,
      name: "Visa Kreditkarte",
      productName: "DKB Visa Kreditkarte",
      type: "credit",
      iban: "DE63 1203 0000 1055 2044 04",
      bic: "BYLADEM1001",
      balance: -486.45,
      availableBalance: 4513.55,
      currency: "EUR",
      creditLimit: 5000,
      status: "active",
      color: "slate",
    },
    {
      id: "acc-fiat",
      userId,
      name: "Fiat-Konto",
      productName: "DKB Girokonto",
      type: "checking",
      iban: "DE93 1203 0000 0000 0123 4567",
      bic: "BYLADEM1001",
      balance: 8420.75,
      availableBalance: 8420.75,
      currency: "EUR",
      status: "active",
      color: "teal",
    },
    {
      id: "acc-sample-giro",
      userId: secondUserId,
      name: "Girokonto",
      productName: "DKB Girokonto",
      type: "checking",
      iban: "DE05 1203 0000 0000 6543 2109",
      bic: "BYLADEM1001",
      balance: 3480.5,
      availableBalance: 3480.5,
      currency: "EUR",
      status: "active",
      color: "sky",
    },
  ];

  const transactions: Transaction[] = [
    { id: "tx-01", accountId: "acc-giro", bookingDate: "2026-12-21", valutaDate: "2026-12-21", counterparty: "REWE Markt GmbH", purpose: "Kartenzahlung Berlin-Mitte", amount: -68.42, currency: "EUR", category: "lebensmittel", status: "pending", kind: "card" },
    { id: "tx-02", accountId: "acc-giro", bookingDate: "2026-12-20", valutaDate: "2026-12-20", counterparty: "DB Vertrieb GmbH", purpose: "ICE Berlin – München", amount: -94.9, currency: "EUR", category: "mobilität", status: "booked", kind: "card" },
    { id: "tx-03", accountId: "acc-giro", bookingDate: "2026-12-18", valutaDate: "2026-12-18", counterparty: "Nordlicht Software GmbH", purpose: "Gehalt Dezember 2026", amount: 3420.0, currency: "EUR", category: "gehalt", status: "booked", kind: "salary" },
    { id: "tx-04", accountId: "acc-giro", bookingDate: "2026-12-17", valutaDate: "2026-12-17", counterparty: "Spotify AB", purpose: "Premium Duo Dezember", amount: -14.99, currency: "EUR", category: "abos", status: "booked", kind: "direct_debit" },
    { id: "tx-05", accountId: "acc-giro", bookingDate: "2026-12-15", valutaDate: "2026-12-15", counterparty: "DKB Depot Sparplan", purpose: "iShares Core MSCI World", amount: -500.0, currency: "EUR", category: "investment", status: "booked", kind: "depot" },
  ];

  const cards: Card[] = [
    { id: "card-debit", accountId: "acc-giro", holderName: "LENA BERGMANN", type: "Visa Debit", label: "DKB Visa Debitkarte", maskedNumber: "4912 •••• •••• 7482", last4: "7482", expiry: "08/29", cvv: "418", status: "active", onlinePayments: true, foreignPayments: true, contactless: true, applePay: true, googlePay: false, dailyLimit: 2500, monthlyLimit: 7500, monthlySpent: 938.57, pinLastChanged: "2025-11-04" },
    { id: "card-credit", accountId: "acc-credit", holderName: "LENA BERGMANN", type: "Visa Credit", label: "DKB Visa Kreditkarte", maskedNumber: "4539 •••• •••• 3019", last4: "3019", expiry: "11/28", cvv: "927", status: "active", onlinePayments: true, foreignPayments: true, contactless: true, applePay: true, googlePay: true, dailyLimit: 3000, monthlyLimit: 5000, monthlySpent: 486.45, pinLastChanged: "2024-06-18" },
    { id: "card-sample-debit", accountId: "acc-sample-giro", holderName: "MARA BEISPIEL", type: "Visa Debit", label: "DKB Visa Debitkarte", maskedNumber: "4912 •••• •••• 2109", last4: "2109", expiry: "06/29", cvv: "***", status: "active", onlinePayments: true, foreignPayments: true, contactless: true, applePay: false, googlePay: false, dailyLimit: 1500, monthlyLimit: 4000, monthlySpent: 0, pinLastChanged: "2026-06-15" },
  ];

  const standingOrders: StandingOrder[] = [
    { id: "so-1", accountId: "acc-giro", recipient: "Wohnbau Prenzlauer Berg eG", iban: "DE75 1001 0010 0045 8120 99", amount: 1085.0, purpose: "Miete inkl. Nebenkosten", interval: "monthly", executionDay: 1, nextExecution: "2027-01-01", status: "active" },
    { id: "so-2", accountId: "acc-giro", recipient: "DKB Tagesgeldkonto", iban: "DE44 1203 0000 1092 8411 02", amount: 600.0, purpose: "Monatliche Sparrate", interval: "monthly", executionDay: 5, nextExecution: "2027-01-05", status: "active" },
  ];

  const holdings: DepotHolding[] = [
    { id: "hold-msci", isin: "IE00B4L5Y983", wkn: "A0RPWH", name: "iShares Core MSCI World UCITS ETF", shortName: "MSCI World ETF", assetClass: "ETF", quantity: 142.5, avgBuyPrice: 84.2, currentPrice: 101.84, dayChangePct: 0.74, savingsPlanMonthly: 500 },
    { id: "hold-sap", isin: "DE0007164600", wkn: "716460", name: "SAP SE Inhaber-Aktien", shortName: "SAP SE", assetClass: "Aktie", quantity: 12, avgBuyPrice: 168.5, currentPrice: 234.6, dayChangePct: 1.42 },
  ];

  const depotOrders: DepotOrder[] = [];
  const messages: MailboxMessage[] = [
    { id: "msg-1", category: "Kontoauszug", title: "Finanzstatus Dezember 2026", preview: "Ihr monatlicher Kontoauszug steht bereit.", body: "Kontoauszug.", date: "2026-12-20", read: false, archived: false, hasAttachment: false },
  ];
  const savedRecipients: SavedRecipient[] = [
    { id: "rec-1", name: "Jonas Bergmann", iban: "DE12 1203 0000 1077 5309 03", bic: "BYLADEM1001" },
  ];

  return {
    version: 1,
    seededAt: new Date().toISOString(),
    users: [user, secondUser],
    sessions: [],
    challenges: [],
    accounts,
    transactions,
    cards,
    standingOrders,
    holdings,
    depotOrders,
    messages,
    savedRecipients,
  };
}

let memoryDb: BankingDatabase | null = null;

export function getDb(): BankingDatabase {
  if (!memoryDb) {
    memoryDb = createSeedDatabase();
  }
  return memoryDb;
}

export function saveDb(db: BankingDatabase): void {
  memoryDb = db;
}

export function resetDb(): BankingDatabase {
  memoryDb = createSeedDatabase();
  return memoryDb;
}

export function sanitizeUser(user: StoredUser): UserProfile {
  const { passwordHash: _ph, passwordSalt: _ps, ...profile } = user;
  return profile;
}
