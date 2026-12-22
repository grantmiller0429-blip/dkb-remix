export type AccountType = "checking" | "savings" | "joint" | "credit";

export type TransactionCategory =
  | "gehalt"
  | "wohnen"
  | "lebensmittel"
  | "mobilität"
  | "freizeit"
  | "shopping"
  | "gesundheit"
  | "zinsen"
  | "umbuchung"
  | "investment"
  | "abos"
  | "sonstiges";

export type TransactionStatus = "booked" | "pending";

export interface UserProfile {
  id: string;
  loginName: string;
  fullName: string;
  email: string;
  phone: string;
  customerSince: string;
  tier: "Aktivstatus" | "Standard";
  preferences: {
    darkMode: boolean;
    privacyMode: boolean;
    pushTransactions: boolean;
    pushSecurity: boolean;
    pushOffers: boolean;
    language: "de" | "en";
  };
}

export interface Account {
  id: string;
  userId: string;
  name: string;
  productName: string;
  type: AccountType;
  iban: string;
  bic: string;
  balance: number; // EUR
  availableBalance: number;
  currency: "EUR";
  interestRate?: number; // % p.a.
  creditLimit?: number;
  overdraftLimit?: number;
  status: "active" | "restricted";
  color: "sky" | "navy" | "teal" | "slate";
}

export interface Transaction {
  id: string;
  accountId: string;
  bookingDate: string; // YYYY-MM-DD
  valutaDate: string; // YYYY-MM-DD
  counterparty: string;
  counterpartyIban?: string;
  counterpartyBic?: string;
  purpose: string;
  amount: number; // positive = inflow, negative = outflow
  currency: "EUR";
  category: TransactionCategory;
  status: TransactionStatus;
  kind: "sepa" | "instant" | "card" | "direct_debit" | "internal" | "salary" | "interest" | "depot";
}

export interface Card {
  id: string;
  accountId: string;
  holderName: string;
  type: "Visa Debit" | "Visa Credit";
  label: string;
  maskedNumber: string;
  last4: string;
  expiry: string;
  demoCvv: string;
  status: "active" | "frozen";
  onlinePayments: boolean;
  foreignPayments: boolean;
  contactless: boolean;
  applePay: boolean;
  googlePay: boolean;
  dailyLimit: number;
  monthlyLimit: number;
  monthlySpent: number;
  pinLastChanged: string;
}

export interface StandingOrder {
  id: string;
  accountId: string;
  recipient: string;
  iban: string;
  amount: number;
  purpose: string;
  interval: "monthly" | "quarterly" | "weekly";
  executionDay: number; // 1-28
  nextExecution: string; // YYYY-MM-DD
  status: "active" | "paused";
}

export interface DepotHolding {
  id: string;
  isin: string;
  wkn: string;
  name: string;
  shortName: string;
  assetClass: "ETF" | "Aktie" | "Anleihe";
  quantity: number;
  avgBuyPrice: number;
  currentPrice: number;
  dayChangePct: number;
  savingsPlanMonthly?: number;
}

export interface DepotOrder {
  id: string;
  holdingId: string;
  isin: string;
  name: string;
  side: "buy" | "sell";
  quantity: number;
  price: number;
  fee: number;
  total: number;
  executedAt: string;
  accountId: string;
}

export interface MailboxMessage {
  id: string;
  category: "Kontoauszug" | "Zinsmitteilung" | "Sicherheit" | "Depot" | "Service";
  title: string;
  preview: string;
  body: string;
  date: string; // YYYY-MM-DD
  read: boolean;
  archived: boolean;
  hasAttachment: boolean;
  attachmentName?: string;
}

export interface SavedRecipient {
  id: string;
  name: string;
  iban: string;
  bic: string;
  note?: string;
}

export interface PendingChallenge {
  id: string;
  type: "login" | "transfer";
  userId: string;
  summary: string;
  verificationCode: string;
  expiresAt: number;
  status: "pending" | "approved" | "rejected";
  payload?: unknown;
}

export interface MonthlyCashflow {
  month: string;
  income: number;
  expenses: number;
}

export interface CategoryBreakdown {
  category: TransactionCategory;
  amount: number;
  percentage: number;
  count: number;
}

export interface AnalyticsResponse {
  totalIncome: number;
  totalExpenses: number;
  netSavings: number;
  savingsRate: number;
  monthly: MonthlyCashflow[];
  categories: CategoryBreakdown[];
}

export interface AuthMeResponse {
  user: UserProfile;
  unreadMessages: number;
  demoMode: true;
}

export interface AccountsSummaryResponse {
  accounts: Account[];
  totalLiquidity: number;
  totalAssets: number;
  depotValue: number;
  depotGain: number;
  depotGainPct: number;
}

export interface DepotResponse {
  holdings: DepotHolding[];
  orders: DepotOrder[];
  totalValue: number;
  totalCost: number;
  totalGain: number;
  totalGainPct: number;
  performance: { date: string; value: number }[];
}

export interface TransferPayload {
  fromAccountId: string;
  mode: "sepa" | "instant" | "internal";
  toAccountId?: string;
  recipient?: string;
  iban?: string;
  bic?: string;
  amount: number;
  purpose: string;
  challengeId?: string;
}
