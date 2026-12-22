import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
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

export interface DemoDatabase {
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

export const DEMO_LOGIN_NAME = "demo.dkb";
export const DEMO_PIN = "123456";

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

export function createSeedDatabase(): DemoDatabase {
  const { salt, hash } = hashPassword(DEMO_PIN);
  const userId = "usr-demo-1";

  const user: StoredUser = {
    id: userId,
    loginName: DEMO_LOGIN_NAME,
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
  ];

  const transactions: Transaction[] = [
    {
      id: "tx-01",
      accountId: "acc-giro",
      bookingDate: "2026-12-21",
      valutaDate: "2026-12-21",
      counterparty: "REWE Markt GmbH",
      purpose: "Kartenzahlung Berlin-Mitte · Visa Debit",
      amount: -68.42,
      currency: "EUR",
      category: "lebensmittel",
      status: "pending",
      kind: "card",
    },
    {
      id: "tx-02",
      accountId: "acc-giro",
      bookingDate: "2026-12-20",
      valutaDate: "2026-12-20",
      counterparty: "DB Vertrieb GmbH",
      purpose: "ICE Berlin – München · Ticket 7X9K2L",
      amount: -94.9,
      currency: "EUR",
      category: "mobilität",
      status: "booked",
      kind: "card",
    },
    {
      id: "tx-03",
      accountId: "acc-giro",
      bookingDate: "2026-12-18",
      valutaDate: "2026-12-18",
      counterparty: "Nordlicht Software GmbH",
      counterpartyIban: "DE02 1005 0000 0190 8821 10",
      counterpartyBic: "BELADEBEXXX",
      purpose: "Gehalt Dezember 2026",
      amount: 3420.0,
      currency: "EUR",
      category: "gehalt",
      status: "booked",
      kind: "salary",
    },
    {
      id: "tx-04",
      accountId: "acc-giro",
      bookingDate: "2026-12-17",
      valutaDate: "2026-12-17",
      counterparty: "Spotify AB",
      purpose: "Premium Duo Dezember",
      amount: -14.99,
      currency: "EUR",
      category: "abos",
      status: "booked",
      kind: "direct_debit",
    },
    {
      id: "tx-05",
      accountId: "acc-giro",
      bookingDate: "2026-12-15",
      valutaDate: "2026-12-15",
      counterparty: "DKB Depot Sparplan",
      purpose: "Ausführung iShares Core MSCI World",
      amount: -500.0,
      currency: "EUR",
      category: "investment",
      status: "booked",
      kind: "depot",
    },
    {
      id: "tx-06",
      accountId: "acc-giro",
      bookingDate: "2026-12-12",
      valutaDate: "2026-12-12",
      counterparty: "DM-Drogerie Markt",
      purpose: "Einkauf Friedrichstraße",
      amount: -31.75,
      currency: "EUR",
      category: "gesundheit",
      status: "booked",
      kind: "card",
    },
    {
      id: "tx-07",
      accountId: "acc-giro",
      bookingDate: "2026-12-09",
      valutaDate: "2026-12-09",
      counterparty: "Zalando Payments GmbH",
      purpose: "Bestellung #38492017",
      amount: -119.5,
      currency: "EUR",
      category: "shopping",
      status: "booked",
      kind: "card",
    },
    {
      id: "tx-08",
      accountId: "acc-giro",
      bookingDate: "2026-12-05",
      valutaDate: "2026-12-05",
      counterparty: "Umbuchung auf Tagesgeld",
      counterpartyIban: "DE44 1203 0000 1092 8411 02",
      counterpartyBic: "BYLADEM1001",
      purpose: "Monatliche Sparrate",
      amount: -600.0,
      currency: "EUR",
      category: "umbuchung",
      status: "booked",
      kind: "internal",
    },
    {
      id: "tx-09",
      accountId: "acc-giro",
      bookingDate: "2026-12-02",
      valutaDate: "2026-12-02",
      counterparty: "Vattenfall Europe Sales",
      purpose: "Abschlag Strom Dezember 2026",
      amount: -74.0,
      currency: "EUR",
      category: "wohnen",
      status: "booked",
      kind: "direct_debit",
    },
    {
      id: "tx-10",
      accountId: "acc-giro",
      bookingDate: "2026-12-01",
      valutaDate: "2026-12-01",
      counterparty: "Wohnbau Prenzlauer Berg eG",
      counterpartyIban: "DE75 1001 0010 0045 8120 99",
      counterpartyBic: "PBNKDEFFXXX",
      purpose: "Miete Dezember 2026 inkl. NK",
      amount: -1085.0,
      currency: "EUR",
      category: "wohnen",
      status: "booked",
      kind: "sepa",
    },
    {
      id: "tx-11",
      accountId: "acc-tagesgeld",
      bookingDate: "2026-12-05",
      valutaDate: "2026-12-05",
      counterparty: "Umbuchung von Girokonto",
      counterpartyIban: "DE89 1203 0000 1048 2917 01",
      counterpartyBic: "BYLADEM1001",
      purpose: "Monatliche Sparrate",
      amount: 600.0,
      currency: "EUR",
      category: "umbuchung",
      status: "booked",
      kind: "internal",
    },
    {
      id: "tx-12",
      accountId: "acc-tagesgeld",
      bookingDate: "2026-09-30",
      valutaDate: "2026-09-30",
      counterparty: "DKB Zinsgutschrift",
      purpose: "Zinsen Q3/2026 · 1,75 % p.a.",
      amount: 76.48,
      currency: "EUR",
      category: "zinsen",
      status: "booked",
      kind: "interest",
    },
    {
      id: "tx-13",
      accountId: "acc-joint",
      bookingDate: "2026-12-16",
      valutaDate: "2026-12-16",
      counterparty: "Alnatura Super Natur Markt",
      purpose: "Wocheneinkauf",
      amount: -112.34,
      currency: "EUR",
      category: "lebensmittel",
      status: "booked",
      kind: "card",
    },
    {
      id: "tx-14",
      accountId: "acc-joint",
      bookingDate: "2026-12-03",
      valutaDate: "2026-12-03",
      counterparty: "Jonas Bergmann",
      purpose: "Haushaltsgeld Dezember",
      amount: 850.0,
      currency: "EUR",
      category: "umbuchung",
      status: "booked",
      kind: "sepa",
    },
    {
      id: "tx-15",
      accountId: "acc-credit",
      bookingDate: "2026-12-19",
      valutaDate: "2026-12-19",
      counterparty: "Booking.com B.V.",
      purpose: "Hotel Boutique Alpenblick · Garmisch",
      amount: -328.0,
      currency: "EUR",
      category: "freizeit",
      status: "booked",
      kind: "card",
    },
    {
      id: "tx-16",
      accountId: "acc-credit",
      bookingDate: "2026-12-11",
      valutaDate: "2026-12-11",
      counterparty: "Lufthansa AG",
      purpose: "Sitzplatzreservierung & Gepäck",
      amount: -158.45,
      currency: "EUR",
      category: "mobilität",
      status: "booked",
      kind: "card",
    },
  ];

  const cards: Card[] = [
    {
      id: "card-debit",
      accountId: "acc-giro",
      holderName: "LENA BERGMANN",
      type: "Visa Debit",
      label: "DKB Visa Debitkarte",
      maskedNumber: "4912 •••• •••• 7482",
      last4: "7482",
      expiry: "08/29",
      demoCvv: "418",
      status: "active",
      onlinePayments: true,
      foreignPayments: true,
      contactless: true,
      applePay: true,
      googlePay: false,
      dailyLimit: 2500,
      monthlyLimit: 7500,
      monthlySpent: 938.57,
      pinLastChanged: "2025-11-04",
    },
    {
      id: "card-credit",
      accountId: "acc-credit",
      holderName: "LENA BERGMANN",
      type: "Visa Credit",
      label: "DKB Visa Kreditkarte",
      maskedNumber: "4539 •••• •••• 3019",
      last4: "3019",
      expiry: "11/28",
      demoCvv: "927",
      status: "active",
      onlinePayments: true,
      foreignPayments: true,
      contactless: true,
      applePay: true,
      googlePay: true,
      dailyLimit: 3000,
      monthlyLimit: 5000,
      monthlySpent: 486.45,
      pinLastChanged: "2024-06-18",
    },
  ];

  const standingOrders: StandingOrder[] = [
    {
      id: "so-1",
      accountId: "acc-giro",
      recipient: "Wohnbau Prenzlauer Berg eG",
      iban: "DE75 1001 0010 0045 8120 99",
      amount: 1085.0,
      purpose: "Miete inkl. Nebenkosten",
      interval: "monthly",
      executionDay: 1,
      nextExecution: "2027-01-01",
      status: "active",
    },
    {
      id: "so-2",
      accountId: "acc-giro",
      recipient: "DKB Tagesgeldkonto",
      iban: "DE44 1203 0000 1092 8411 02",
      amount: 600.0,
      purpose: "Monatliche Sparrate",
      interval: "monthly",
      executionDay: 5,
      nextExecution: "2027-01-05",
      status: "active",
    },
    {
      id: "so-3",
      accountId: "acc-giro",
      recipient: "Urban Sports Club GmbH",
      iban: "DE22 5001 0517 5407 3249 31",
      amount: 66.0,
      purpose: "Mitgliedschaft M",
      interval: "monthly",
      executionDay: 15,
      nextExecution: "2027-01-15",
      status: "paused",
    },
  ];

  const holdings: DepotHolding[] = [
    {
      id: "hold-msci",
      isin: "IE00B4L5Y983",
      wkn: "A0RPWH",
      name: "iShares Core MSCI World UCITS ETF",
      shortName: "MSCI World ETF",
      assetClass: "ETF",
      quantity: 142.5,
      avgBuyPrice: 84.2,
      currentPrice: 101.84,
      dayChangePct: 0.74,
      savingsPlanMonthly: 500,
    },
    {
      id: "hold-em",
      isin: "IE00BKM4GZ66",
      wkn: "A111X9",
      name: "iShares Core MSCI Emerging Markets IMI",
      shortName: "MSCI EM IMI",
      assetClass: "ETF",
      quantity: 118,
      avgBuyPrice: 31.4,
      currentPrice: 35.12,
      dayChangePct: -0.31,
      savingsPlanMonthly: 150,
    },
    {
      id: "hold-sap",
      isin: "DE0007164600",
      wkn: "716460",
      name: "SAP SE Inhaber-Aktien",
      shortName: "SAP SE",
      assetClass: "Aktie",
      quantity: 12,
      avgBuyPrice: 168.5,
      currentPrice: 234.6,
      dayChangePct: 1.42,
    },
    {
      id: "hold-bund",
      isin: "DE0001102580",
      wkn: "110258",
      name: "Bundesrepublik Deutschland Anleihe 2032",
      shortName: "Bundesanleihe 32",
      assetClass: "Anleihe",
      quantity: 3,
      avgBuyPrice: 965.0,
      currentPrice: 988.4,
      dayChangePct: 0.12,
    },
  ];

  const depotOrders: DepotOrder[] = [
    {
      id: "ord-1",
      holdingId: "hold-msci",
      isin: "IE00B4L5Y983",
      name: "iShares Core MSCI World UCITS ETF",
      side: "buy",
      quantity: 4.91,
      price: 101.84,
      fee: 1.5,
      total: 501.53,
      executedAt: "2026-12-15T09:14:00Z",
      accountId: "acc-giro",
    },
  ];

  const messages: MailboxMessage[] = [
    {
      id: "msg-1",
      category: "Kontoauszug",
      title: "Finanzstatus & Kontoauszug Dezember 2026",
      preview: "Ihr monatlicher Kontoauszug für das Girokonto DE89 •••• 1701 steht bereit.",
      body: "Guten Tag Lena Bergmann,\n\nIhr Kontoauszug für den Zeitraum 01.12.2026 – 21.12.2026 wurde im Postfach bereitgestellt.\n\nAktueller Saldo (Demo): 6.842,37 EUR\nOffene Vormerkungen: -68,42 EUR\n\nHinweis: Dies ist ein simuliertes Dokument innerhalb des DKB Demo-Prototyps.",
      date: "2026-12-20",
      read: false,
      archived: false,
      hasAttachment: true,
      attachmentName: "Kontoauszug_2026_12_Demo.txt",
    },
    {
      id: "msg-2",
      category: "Zinsmitteilung",
      title: "Zinssatz auf Ihrem Tagesgeldkonto: 1,75 % p.a.",
      preview: "Aktuelle Übersicht Ihrer variablen Verzinsung und der nächsten Gutschrift.",
      body: "Guten Tag Lena Bergmann,\n\nfür Ihr DKB Tagesgeldkonto (DE44 •••• 1102) gilt weiterhin ein variabler Zinssatz von 1,75 % p.a. Die nächste Zinsgutschrift erfolgt automatisch zum Quartalsende.\n\nIhr Demo-Zinssatz wird im Dashboard fortlaufend angezeigt.",
      date: "2026-12-10",
      read: false,
      archived: false,
      hasAttachment: false,
    },
    {
      id: "msg-3",
      category: "Depot",
      title: "Wertpapierabrechnung ETF-Sparplan ausgeführt",
      preview: "iShares Core MSCI World UCITS ETF · 4,91 Anteile zu 101,84 EUR.",
      body: "Guten Tag Lena Bergmann,\n\nIhr Sparplan wurde wie gewünscht ausgeführt:\n\nWertpapier: iShares Core MSCI World UCITS ETF (IE00B4L5Y983)\nStück: 4,91\nKurs: 101,84 EUR\nAusführungsentgelt: 1,50 EUR\n\nVielen Dank, dass Sie diesen Demo-Prototyp testen.",
      date: "2026-12-15",
      read: true,
      archived: false,
      hasAttachment: true,
      attachmentName: "Sparplan_Abrechnung_Dez2026.txt",
    },
    {
      id: "msg-4",
      category: "Sicherheit",
      title: "DKB-App Freigabe aktiviert (Demo)",
      preview: "Anmeldungen und Überweisungen über 1.000 EUR werden per Push-Freigabe bestätigt.",
      body: "Sicherheitshinweis:\n\nIn diesem Prototyp wird die Zwei-Faktor-Authentifizierung (SCA / DKB-App) lokal simuliert. Es werden keine echten Push-Nachrichten versendet und keine echten Bankdaten gespeichert.",
      date: "2026-11-28",
      read: true,
      archived: false,
      hasAttachment: false,
    },
  ];

  const savedRecipients: SavedRecipient[] = [
    {
      id: "rec-1",
      name: "Jonas Bergmann",
      iban: "DE12 1203 0000 1077 5309 03",
      bic: "BYLADEM1001",
      note: "Haushaltskonto",
    },
    {
      id: "rec-2",
      name: "Wohnbau Prenzlauer Berg eG",
      iban: "DE75 1001 0010 0045 8120 99",
      bic: "PBNKDEFFXXX",
      note: "Vermieter",
    },
    {
      id: "rec-3",
      name: "Clara Hoffmann",
      iban: "DE27 1007 7777 0209 2997 00",
      bic: "NORSDE51XXX",
      note: "Freundin",
    },
  ];

  return {
    version: 1,
    seededAt: new Date().toISOString(),
    users: [user],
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

const DATA_DIR = path.resolve(process.cwd(), "server", "data");
const DATA_FILE = path.join(DATA_DIR, "dkb-demo.json");

let memoryDb: DemoDatabase | null = null;
let filePersistenceAvailable = true;

function loadDatabase(): DemoDatabase {
  if (memoryDb) return memoryDb;

  try {
    if (fs.existsSync(DATA_FILE)) {
      const raw = fs.readFileSync(DATA_FILE, "utf-8");
      const parsed = JSON.parse(raw) as DemoDatabase;
      if (parsed && parsed.version === 1 && Array.isArray(parsed.accounts)) {
        memoryDb = parsed;
        return memoryDb;
      }
    }
  } catch {
    filePersistenceAvailable = false;
  }

  const seeded = createSeedDatabase();
  memoryDb = seeded;
  persistDatabase(seeded);
  return seeded;
}

function persistDatabase(db: DemoDatabase): void {
  if (!filePersistenceAvailable) return;
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const tmpFile = `${DATA_FILE}.${process.pid}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(db, null, 2), "utf-8");
    fs.renameSync(tmpFile, DATA_FILE);
  } catch {
    // Vercel serverless / read-only filesystem fallback
    filePersistenceAvailable = false;
  }
}

export function getDb(): DemoDatabase {
  return loadDatabase();
}

export function saveDb(db: DemoDatabase): void {
  memoryDb = db;
  persistDatabase(db);
}

export function resetDb(): DemoDatabase {
  const seeded = createSeedDatabase();
  memoryDb = seeded;
  persistDatabase(seeded);
  return seeded;
}

export function sanitizeUser(user: StoredUser): UserProfile {
  const { passwordHash: _ph, passwordSalt: _ps, ...profile } = user;
  return profile;
}
