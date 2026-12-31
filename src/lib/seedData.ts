import type {
  Account,
  Card,
  DepotHolding,
  MailboxMessage,
  SavedRecipient,
  StandingOrder,
  Transaction,
  UserProfile,
} from "@shared/types";

export interface FirestoreUserProfile extends UserProfile {
  uid: string;
  seeded: boolean;
}

export interface StarterBankingData {
  profile: FirestoreUserProfile;
  accounts: Account[];
  transactions: Transaction[];
  cards: Card[];
  standingOrders: StandingOrder[];
  holdings: DepotHolding[];
  messages: MailboxMessage[];
  recipients: SavedRecipient[];
}

export function createStarterBankingData(params: {
  uid: string;
  displayName?: string | null;
  email?: string | null;
}): StarterBankingData {
  const fullName = (params.displayName?.trim() || "DKB Kundin").slice(0, 120);
  const email = (params.email?.trim() || "user@example.com").slice(0, 320);
  const loginName = (email.split("@")[0] || "kunde.dkb").slice(0, 120);
  const holderUpper = fullName.toUpperCase().slice(0, 100);
  const today = new Date().toISOString().slice(0, 10);

  const profile: FirestoreUserProfile = {
    id: params.uid,
    uid: params.uid,
    loginName,
    fullName,
    email,
    phone: "+49 170 •••• 482",
    customerSince: today,
    tier: "Aktivstatus",
    preferences: {
      darkMode: false,
      privacyMode: false,
      pushTransactions: true,
      pushSecurity: true,
      pushOffers: false,
      language: "de",
    },
    seeded: true,
  };

  const accounts: Account[] = [
    {
      id: "acc-giro",
      userId: params.uid,
      name: "Girokonto",
      productName: "DKB Girokonto",
      type: "checking",
      iban: "DE67 1203 0000 1048 2917 01",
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
      userId: params.uid,
      name: "Tagesgeld",
      productName: "DKB Tagesgeldkonto",
      type: "savings",
      iban: "DE93 1203 0000 1092 8411 02",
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
      userId: params.uid,
      name: "Haushalt & Reise",
      productName: "DKB Gemeinschaftskonto",
      type: "joint",
      iban: "DE72 1203 0000 1077 5309 03",
      bic: "BYLADEM1001",
      balance: 2318.92,
      availableBalance: 2318.92,
      currency: "EUR",
      status: "active",
      color: "navy",
    },
    {
      id: "acc-credit",
      userId: params.uid,
      name: "Visa Kreditkarte",
      productName: "DKB Visa Kreditkarte",
      type: "credit",
      iban: "DE24 1203 0000 1055 2044 04",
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
      purpose: "Kartenzahlung Berlin-Mitte",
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
      purpose: "ICE Berlin – München",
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
      purpose: "iShares Core MSCI World",
      amount: -500.0,
      currency: "EUR",
      category: "investment",
      status: "booked",
      kind: "depot",
    },
    {
      id: "tx-06",
      accountId: "acc-giro",
      bookingDate: "2026-12-01",
      valutaDate: "2026-12-01",
      counterparty: "Wohnbau Prenzlauer Berg eG",
      purpose: "Miete Dezember inkl. Nebenkosten",
      amount: -1085.0,
      currency: "EUR",
      category: "wohnen",
      status: "booked",
      kind: "sepa",
    },
    {
      id: "tx-07",
      accountId: "acc-tagesgeld",
      bookingDate: "2026-12-01",
      valutaDate: "2026-12-01",
      counterparty: "DKB Zinsgutschrift",
      purpose: "Tagesgeld Zinsen Q4",
      amount: 26.9,
      currency: "EUR",
      category: "zinsen",
      status: "booked",
      kind: "interest",
    },
    {
      id: "tx-08",
      accountId: "acc-giro",
      bookingDate: "2026-11-18",
      valutaDate: "2026-11-18",
      counterparty: "Nordlicht Software GmbH",
      purpose: "Gehalt November 2026",
      amount: 3420.0,
      currency: "EUR",
      category: "gehalt",
      status: "booked",
      kind: "salary",
    },
    {
      id: "tx-09",
      accountId: "acc-giro",
      bookingDate: "2026-11-01",
      valutaDate: "2026-11-01",
      counterparty: "Wohnbau Prenzlauer Berg eG",
      purpose: "Miete November inkl. Nebenkosten",
      amount: -1085.0,
      currency: "EUR",
      category: "wohnen",
      status: "booked",
      kind: "sepa",
    },
  ];

  const cards: Card[] = [
    {
      id: "card-debit",
      accountId: "acc-giro",
      holderName: holderUpper,
      type: "Visa Debit",
      label: "DKB Visa Debitkarte",
      maskedNumber: "4912 •••• •••• 7482",
      last4: "7482",
      expiry: "08/29",
      cvv: "***",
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
      holderName: holderUpper,
      type: "Visa Credit",
      label: "DKB Visa Kreditkarte",
      maskedNumber: "4539 •••• •••• 3019",
      last4: "3019",
      expiry: "11/28",
      cvv: "***",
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
      iban: "DE27 1001 0010 0045 8120 99",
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
      iban: "DE93 1203 0000 1092 8411 02",
      amount: 600.0,
      purpose: "Monatliche Sparrate",
      interval: "monthly",
      executionDay: 5,
      nextExecution: "2027-01-05",
      status: "active",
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
  ];

  const messages: MailboxMessage[] = [
    {
      id: "msg-1",
      category: "Kontoauszug",
      title: "Finanzstatus Dezember 2026",
      preview: "Ihr monatlicher Kontoauszug steht im Postfach bereit.",
      body: "Sehr geehrte Kundin, sehr geehrter Kunde,\n\nIhr aktueller Finanzstatus für Dezember 2026 wurde erstellt und sicher in Cloud Firestore archiviert.",
      date: "2026-12-20",
      read: false,
      archived: false,
      hasAttachment: true,
      attachmentName: "DKB_Finanzstatus_Dezember_2026.txt",
    },
    {
      id: "msg-2",
      category: "Sicherheit",
      title: "Google-Anmeldung erfolgreich aktiviert",
      preview: "Ihr Online-Banking ist jetzt mit Firebase Authentication geschützt.",
      body: "Ihr DKB Online-Banking-Konto wurde erfolgreich mit Firebase Authentication und Cloud Firestore verbunden.",
      date: today,
      read: false,
      archived: false,
      hasAttachment: false,
    },
  ];

  const recipients: SavedRecipient[] = [
    {
      id: "rec-1",
      name: "Jonas Bergmann",
      iban: "DE72 1203 0000 1077 5309 03",
      bic: "BYLADEM1001",
    },
    {
      id: "rec-2",
      name: "Wohnbau Prenzlauer Berg eG",
      iban: "DE27 1001 0010 0045 8120 99",
      bic: "PBNKDEFFXXX",
    },
    DEFAULT_THIRD_RECIPIENT,
  ];

  return {
    profile,
    accounts,
    transactions,
    cards,
    standingOrders,
    holdings,
    messages,
    recipients,
  };
}

export const DEFAULT_THIRD_RECIPIENT: SavedRecipient = {
  id: "rec-3",
  name: "Clara Lindner",
  iban: "DE19 5004 0000 0184 9273 00",
  bic: "COBADEFFXXX",
  note: "Commerzbank · Privat",
};
