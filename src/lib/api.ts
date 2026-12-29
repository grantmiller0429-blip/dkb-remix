import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile as updateFirebaseProfile,
} from "firebase/auth";
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  writeBatch,
} from "firebase/firestore";
import type {
  Account,
  AccountsSummaryResponse,
  AnalyticsResponse,
  AuthMeResponse,
  Card,
  CategoryBreakdown,
  DepotHolding,
  DepotOrder,
  DepotResponse,
  MailboxMessage,
  SavedRecipient,
  StandingOrder,
  Transaction,
  TransactionCategory,
  TransferPayload,
  UserProfile,
} from "@shared/types";
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from "@/lib/firebase";
import { createStarterBankingData, type FirestoreUserProfile } from "@/lib/seedData";

const TRANSFER_2FA_THRESHOLD = 1000;
const CHALLENGE_TTL_MS = 1000 * 60 * 5;

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export interface LoginChallengeResponse {
  status: "requires_2fa";
  challengeId: string;
  verificationCode: string;
  expiresAt: number;
  summary: string;
}

export interface LoginSuccessResponse {
  status: "authenticated";
  token: string;
  user: UserProfile;
}

interface PendingTransferChallenge {
  userId: string;
  payload: TransferPayload;
  verificationCode: string;
  expiresAt: number;
}

const pendingChallenges = new Map<string, PendingTransferChallenge>();

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function makeId(prefix: string): string {
  const rand =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID().slice(0, 12)
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  return `${prefix}-${rand}`;
}

export function isValidIban(raw: string): boolean {
  const iban = raw.replace(/\s+/g, "").toUpperCase();
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(iban)) return false;
  const rearranged = iban.slice(4) + iban.slice(0, 4);
  let remainder = 0;
  for (let i = 0; i < rearranged.length; i++) {
    const code = rearranged.charCodeAt(i);
    const digits = code >= 65 && code <= 90 ? String(code - 55) : rearranged[i];
    for (let j = 0; j < digits.length; j++) {
      remainder = (remainder * 10 + Number(digits[j])) % 97;
    }
  }
  return remainder === 1;
}

export function formatIban(raw: string): string {
  return raw
    .replace(/\s+/g, "")
    .toUpperCase()
    .replace(/(.{4})/g, "$1 ")
    .trim();
}

function requireUid(): string {
  const uid = auth.currentUser?.uid;
  if (!uid) {
    throw new ApiError(401, "Nicht angemeldet. Bitte mit Google anmelden.");
  }
  return uid;
}

function stripUndefined<T extends Record<string, unknown>>(obj: T): T {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) out[k] = v;
  }
  return out as T;
}

function toUserProfile(data: FirestoreUserProfile): UserProfile {
  return {
    id: data.uid,
    loginName: data.loginName,
    fullName: data.fullName,
    email: data.email,
    phone: data.phone,
    customerSince: data.customerSince,
    tier: data.tier,
    preferences: data.preferences,
  };
}

let seedingPromise: Promise<FirestoreUserProfile> | null = null;
let seededUid: string | null = null;

async function ensureUserSeeded(): Promise<FirestoreUserProfile> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new ApiError(401, "Nicht angemeldet. Bitte mit Google anmelden.");
  }

  const uid = currentUser.uid;
  const userPath = `users/${uid}`;
  const userRef = doc(db, "users", uid);

  let snap;
  try {
    snap = await getDoc(userRef);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, userPath);
  }

  if (snap.exists()) {
    seededUid = uid;
    return snap.data() as FirestoreUserProfile;
  }

  if (seedingPromise && seededUid === uid) {
    return seedingPromise;
  }

  seededUid = uid;
  seedingPromise = (async () => {
    const starter = createStarterBankingData({
      uid,
      displayName: currentUser.displayName,
      email: currentUser.email,
    });

    const batch = writeBatch(db);
    const { id: _ignoredId, ...profileDoc } = starter.profile;
    batch.set(userRef, profileDoc);

    for (const acc of starter.accounts) {
      batch.set(doc(db, "users", uid, "accounts", acc.id), stripUndefined(acc as unknown as Record<string, unknown>));
    }
    for (const tx of starter.transactions) {
      batch.set(doc(db, "users", uid, "transactions", tx.id), stripUndefined(tx as unknown as Record<string, unknown>));
    }
    for (const card of starter.cards) {
      batch.set(doc(db, "users", uid, "cards", card.id), stripUndefined(card as unknown as Record<string, unknown>));
    }
    for (const so of starter.standingOrders) {
      batch.set(doc(db, "users", uid, "standingOrders", so.id), stripUndefined(so as unknown as Record<string, unknown>));
    }
    for (const holding of starter.holdings) {
      batch.set(doc(db, "users", uid, "holdings", holding.id), stripUndefined(holding as unknown as Record<string, unknown>));
    }
    for (const msg of starter.messages) {
      batch.set(doc(db, "users", uid, "messages", msg.id), stripUndefined(msg as unknown as Record<string, unknown>));
    }
    for (const rec of starter.recipients) {
      batch.set(doc(db, "users", uid, "recipients", rec.id), stripUndefined(rec as unknown as Record<string, unknown>));
    }

    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, userPath);
    }

    return starter.profile;
  })();

  try {
    return await seedingPromise;
  } finally {
    seedingPromise = null;
  }
}

async function listSubcollection<T>(uid: string, subcollection: string): Promise<T[]> {
  const colPath = `users/${uid}/${subcollection}`;
  try {
    const snap = await getDocs(collection(db, "users", uid, subcollection));
    return snap.docs.map((d) => d.data() as T);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, colPath);
  }
}

async function executeTransferBatch(uid: string, payload: TransferPayload): Promise<Transaction> {
  const accounts = await listSubcollection<Account>(uid, "accounts");
  const source = accounts.find((a) => a.id === payload.fromAccountId);
  if (!source) {
    throw new ApiError(400, "Auftraggeberkonto wurde nicht gefunden.");
  }
  if (!Number.isFinite(payload.amount) || payload.amount <= 0) {
    throw new ApiError(400, "Bitte einen gültigen Betrag größer als 0 € eingeben.");
  }
  if (source.availableBalance < payload.amount) {
    throw new ApiError(400, "Das verfügbare Guthaben reicht für diese Überweisung nicht aus.");
  }

  const date = todayIso();
  const txId = makeId("tx");
  const purpose = (payload.purpose || "Überweisung").trim().slice(0, 280);
  const transaction: Transaction = {
    id: txId,
    accountId: source.id,
    bookingDate: date,
    valutaDate: date,
    counterparty: (payload.mode === "internal" ? "Umbuchung" : (payload.recipient ?? "").trim()).slice(0, 140),
    counterpartyIban: payload.mode === "internal" ? undefined : formatIban(payload.iban ?? "").slice(0, 42),
    purpose,
    amount: -round2(payload.amount),
    currency: "EUR",
    category: payload.mode === "internal" ? "umbuchung" : "sonstiges",
    status: "booked",
    kind: payload.mode,
  };

  const batch = writeBatch(db);
  const sourceRef = doc(db, "users", uid, "accounts", source.id);

  if (payload.mode === "internal") {
    const destination = accounts.find((a) => a.id === payload.toAccountId);
    if (!destination || destination.id === source.id) {
      throw new ApiError(400, "Bitte ein anderes eigenes Zielkonto auswählen.");
    }
    transaction.counterparty = destination.name.slice(0, 140);

    batch.update(sourceRef, {
      balance: round2(source.balance - payload.amount),
      availableBalance: round2(source.availableBalance - payload.amount),
    });
    batch.update(doc(db, "users", uid, "accounts", destination.id), {
      balance: round2(destination.balance + payload.amount),
      availableBalance: round2(destination.availableBalance + payload.amount),
    });

    const inflowTx: Transaction = {
      ...transaction,
      id: makeId("tx"),
      accountId: destination.id,
      counterparty: source.name.slice(0, 140),
      counterpartyIban: source.iban.slice(0, 42),
      amount: round2(payload.amount),
    };
    batch.set(
      doc(db, "users", uid, "transactions", transaction.id),
      stripUndefined(transaction as unknown as Record<string, unknown>)
    );
    batch.set(
      doc(db, "users", uid, "transactions", inflowTx.id),
      stripUndefined(inflowTx as unknown as Record<string, unknown>)
    );
  } else {
    const iban = payload.iban?.trim() ?? "";
    if (!payload.recipient?.trim() || !isValidIban(iban)) {
      throw new ApiError(400, "Bitte einen Empfänger und eine gültige IBAN eingeben.");
    }
    batch.update(sourceRef, {
      balance: round2(source.balance - payload.amount),
      availableBalance: round2(source.availableBalance - payload.amount),
    });
    batch.set(
      doc(db, "users", uid, "transactions", transaction.id),
      stripUndefined(transaction as unknown as Record<string, unknown>)
    );
  }

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${uid}/transactions/${transaction.id}`);
  }

  return transaction;
}

export const api = {
  signInWithGoogle: async (): Promise<UserProfile> => {
    const standaloneUrl = new URL(window.location.href);
    if (standaloneUrl.hostname === "127.0.0.1") {
      standaloneUrl.hostname = "localhost";
      window.location.replace(standaloneUrl.toString());
      throw new ApiError(0, "Weiterleitung auf localhost …");
    }

    await signInWithPopup(auth, googleProvider);
    const profile = await ensureUserSeeded();
    return toUserProfile(profile);
  },

  signInWithEmail: async (email: string, password: string): Promise<UserProfile> => {
    await signInWithEmailAndPassword(auth, email.trim(), password);
    const profile = await ensureUserSeeded();
    return toUserProfile(profile);
  },

  registerWithEmail: async (
    email: string,
    password: string,
    fullName?: string
  ): Promise<UserProfile> => {
    const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
    const cleanName = fullName?.trim().slice(0, 120);
    if (cleanName) {
      await updateFirebaseProfile(cred.user, { displayName: cleanName });
    }
    const profile = await ensureUserSeeded();
    if (cleanName && profile.fullName !== cleanName) {
      const { user } = await api.updateProfile({ fullName: cleanName });
      return user;
    }
    return toUserProfile(profile);
  },

  logout: async (): Promise<void> => {
    pendingChallenges.clear();
    seededUid = null;
    await signOut(auth);
  },

  me: async (): Promise<AuthMeResponse> => {
    const profile = await ensureUserSeeded();
    const messages = await listSubcollection<MailboxMessage>(profile.uid, "messages");
    const unreadMessages = messages.filter((m) => !m.read && !m.archived).length;
    return { user: toUserProfile(profile), unreadMessages };
  },

  updateProfile: async (payload: {
    fullName?: string;
    email?: string;
    phone?: string;
    preferences?: Partial<UserProfile["preferences"]>;
  }): Promise<{ user: UserProfile }> => {
    const uid = requireUid();
    const existing = await ensureUserSeeded();
    const updated: FirestoreUserProfile = {
      ...existing,
      fullName: (payload.fullName?.trim() || existing.fullName).slice(0, 120),
      email: (payload.email?.trim() || existing.email).slice(0, 320),
      phone: (payload.phone?.trim() || existing.phone).slice(0, 40),
      preferences: {
        ...existing.preferences,
        ...(payload.preferences ?? {}),
      },
    };
    const { id: _ignoredId, ...docData } = updated;
    const path = `users/${uid}`;
    try {
      await setDoc(doc(db, "users", uid), docData);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
    return { user: toUserProfile(updated) };
  },

  accounts: async (): Promise<AccountsSummaryResponse> => {
    const uid = requireUid();
    const [accounts, holdings] = await Promise.all([
      listSubcollection<Account>(uid, "accounts"),
      listSubcollection<DepotHolding>(uid, "holdings"),
    ]);

    const totalLiquidity = round2(
      accounts.filter((a) => a.type !== "credit").reduce((sum, a) => sum + a.balance, 0)
    );
    const depotValue = round2(
      holdings.reduce((sum, h) => sum + h.quantity * h.currentPrice, 0)
    );
    const depotCost = round2(
      holdings.reduce((sum, h) => sum + h.quantity * h.avgBuyPrice, 0)
    );
    const depotGain = round2(depotValue - depotCost);
    const depotGainPct = depotCost > 0 ? round2((depotGain / depotCost) * 100) : 0;

    return {
      accounts,
      totalLiquidity,
      totalAssets: round2(totalLiquidity + depotValue),
      depotValue,
      depotGain,
      depotGainPct,
    };
  },

  renameAccount: async (id: string, name: string): Promise<{ account: Account }> => {
    const uid = requireUid();
    const cleanName = name.trim().slice(0, 80);
    if (!cleanName) {
      throw new ApiError(400, "Bitte einen Kontonamen eingeben.");
    }
    const path = `users/${uid}/accounts/${id}`;
    const ref = doc(db, "users", uid, "accounts", id);
    let snap;
    try {
      snap = await getDoc(ref);
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, path);
    }
    if (!snap.exists()) {
      throw new ApiError(404, "Konto nicht gefunden.");
    }
    const account = { ...(snap.data() as Account), name: cleanName };
    try {
      await updateDoc(ref, { name: cleanName });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
    return { account };
  },

  transactions: async (params?: {
    accountId?: string;
    category?: string;
    direction?: string;
    q?: string;
    limit?: number;
  }): Promise<{ transactions: Transaction[]; total: number }> => {
    const uid = requireUid();
    let list = await listSubcollection<Transaction>(uid, "transactions");
    list.sort((a, b) => b.bookingDate.localeCompare(a.bookingDate) || b.id.localeCompare(a.id));

    if (params?.accountId && params.accountId !== "all") {
      list = list.filter((t) => t.accountId === params.accountId);
    }
    if (params?.category && params.category !== "all") {
      list = list.filter((t) => t.category === params.category);
    }
    if (params?.direction === "in") {
      list = list.filter((t) => t.amount > 0);
    } else if (params?.direction === "out") {
      list = list.filter((t) => t.amount < 0);
    }
    if (params?.q) {
      const q = params.q.toLowerCase();
      list = list.filter(
        (t) =>
          t.counterparty.toLowerCase().includes(q) ||
          t.purpose.toLowerCase().includes(q)
      );
    }

    const total = list.length;
    if (params?.limit && params.limit > 0) {
      list = list.slice(0, params.limit);
    }
    return { transactions: list, total };
  },

  recipients: async (): Promise<{ recipients: SavedRecipient[] }> => {
    const uid = requireUid();
    const recipients = await listSubcollection<SavedRecipient>(uid, "recipients");
    return { recipients };
  },

  transfer: async (
    payload: TransferPayload
  ): Promise<
    | { status: "completed"; transaction: Transaction; message: string }
    | LoginChallengeResponse
  > => {
    const uid = requireUid();
    if (!["sepa", "instant", "internal"].includes(payload.mode)) {
      throw new ApiError(400, "Ungültige Überweisungsart.");
    }
    if (!Number.isFinite(payload.amount) || payload.amount <= 0) {
      throw new ApiError(400, "Bitte einen gültigen Betrag größer als 0 € eingeben.");
    }

    const accounts = await listSubcollection<Account>(uid, "accounts");
    const source = accounts.find((a) => a.id === payload.fromAccountId);
    if (!source) {
      throw new ApiError(400, "Auftraggeberkonto wurde nicht gefunden.");
    }
    if (source.availableBalance < payload.amount) {
      throw new ApiError(400, "Das verfügbare Guthaben reicht für diese Überweisung nicht aus.");
    }
    if (payload.mode === "internal") {
      const destination = accounts.find((a) => a.id === payload.toAccountId);
      if (!destination || destination.id === source.id) {
        throw new ApiError(400, "Bitte ein anderes eigenes Zielkonto auswählen.");
      }
    } else if (!payload.recipient?.trim() || !isValidIban(payload.iban ?? "")) {
      throw new ApiError(400, "Bitte einen Empfänger und eine gültige IBAN eingeben.");
    }

    if (payload.amount >= TRANSFER_2FA_THRESHOLD) {
      const challengeId = makeId("chl");
      const expiresAt = Date.now() + CHALLENGE_TTL_MS;
      const verificationCode = String(Math.floor(10 + Math.random() * 89));
      pendingChallenges.set(challengeId, {
        userId: uid,
        payload,
        verificationCode,
        expiresAt,
      });
      return {
        status: "requires_2fa",
        challengeId,
        verificationCode,
        expiresAt,
        summary: `${
          payload.mode === "instant"
            ? "Echtzeit-Überweisung"
            : payload.mode === "internal"
              ? "Umbuchung"
              : "SEPA-Überweisung"
        } über ${payload.amount.toFixed(2).replace(".", ",")} €`,
      };
    }

    const transaction = await executeTransferBatch(uid, payload);
    return {
      status: "completed",
      transaction,
      message:
        payload.mode === "instant"
          ? "Echtzeit-Überweisung erfolgreich ausgeführt."
          : "Überweisung erfolgreich ausgeführt.",
    };
  },

  approve2fa: async (
    challengeId: string,
    approve: boolean
  ): Promise<
    | LoginSuccessResponse
    | { status: "completed"; transaction: Transaction; message: string }
    | { status: "rejected"; message: string }
  > => {
    const uid = requireUid();
    const challenge = pendingChallenges.get(challengeId);
    if (!challenge || challenge.userId !== uid || challenge.expiresAt <= Date.now()) {
      pendingChallenges.delete(challengeId);
      throw new ApiError(404, "Freigabe-Anfrage abgelaufen oder nicht gefunden.");
    }

    pendingChallenges.delete(challengeId);
    if (!approve) {
      return { status: "rejected", message: "Freigabe wurde abgelehnt." };
    }

    const transaction = await executeTransferBatch(uid, challenge.payload);
    return {
      status: "completed",
      transaction,
      message: "Überweisung erfolgreich ausgeführt.",
    };
  },

  standingOrders: async (): Promise<{ standingOrders: StandingOrder[] }> => {
    const uid = requireUid();
    const standingOrders = await listSubcollection<StandingOrder>(uid, "standingOrders");
    return { standingOrders };
  },

  createStandingOrder: async (payload: {
    accountId: string;
    recipient: string;
    iban: string;
    amount: number;
    purpose: string;
    interval: StandingOrder["interval"];
    executionDay: number;
  }): Promise<{ standingOrder: StandingOrder }> => {
    const uid = requireUid();
    if (!payload.recipient.trim() || !isValidIban(payload.iban)) {
      throw new ApiError(400, "Bitte Empfänger und eine gültige IBAN eingeben.");
    }
    if (!Number.isFinite(payload.amount) || payload.amount <= 0) {
      throw new ApiError(400, "Bitte einen gültigen Betrag größer als 0 € eingeben.");
    }
    const day = Math.min(28, Math.max(1, Math.round(payload.executionDay || 1)));
    const now = new Date();
    const nextMonth = new Date(now.getFullYear(), now.getMonth() + 1, day);
    const standingOrder: StandingOrder = {
      id: makeId("so"),
      accountId: payload.accountId,
      recipient: payload.recipient.trim().slice(0, 120),
      iban: formatIban(payload.iban).slice(0, 42),
      amount: round2(payload.amount),
      purpose: (payload.purpose || "Dauerauftrag").trim().slice(0, 200),
      interval: payload.interval,
      executionDay: day,
      nextExecution: nextMonth.toISOString().slice(0, 10),
      status: "active",
    };

    const path = `users/${uid}/standingOrders/${standingOrder.id}`;
    try {
      await setDoc(doc(db, "users", uid, "standingOrders", standingOrder.id), standingOrder);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
    return { standingOrder };
  },

  updateStandingOrder: async (
    id: string,
    payload: Partial<StandingOrder>
  ): Promise<{ standingOrder: StandingOrder }> => {
    const uid = requireUid();
    const path = `users/${uid}/standingOrders/${id}`;
    const ref = doc(db, "users", uid, "standingOrders", id);
    let snap;
    try {
      snap = await getDoc(ref);
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, path);
    }
    if (!snap.exists()) {
      throw new ApiError(404, "Dauerauftrag nicht gefunden.");
    }
    const existing = snap.data() as StandingOrder;
    const updated: StandingOrder = {
      ...existing,
      ...(payload.status ? { status: payload.status } : {}),
      ...(payload.amount !== undefined ? { amount: round2(payload.amount) } : {}),
      ...(payload.purpose !== undefined ? { purpose: payload.purpose.trim().slice(0, 200) } : {}),
    };
    try {
      await setDoc(ref, updated);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
    return { standingOrder: updated };
  },

  deleteStandingOrder: async (id: string): Promise<{ ok: boolean }> => {
    const uid = requireUid();
    const path = `users/${uid}/standingOrders/${id}`;
    try {
      await deleteDoc(doc(db, "users", uid, "standingOrders", id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    }
    return { ok: true };
  },

  cards: async (): Promise<{ cards: Card[] }> => {
    const uid = requireUid();
    const cards = await listSubcollection<Card>(uid, "cards");
    return { cards };
  },

  updateCard: async (
    id: string,
    payload: {
      status?: "active" | "frozen";
      onlinePayments?: boolean;
      foreignPayments?: boolean;
      contactless?: boolean;
      applePay?: boolean;
      googlePay?: boolean;
      dailyLimit?: number;
      monthlyLimit?: number;
      resetPin?: boolean;
    }
  ): Promise<{ card: Card }> => {
    const uid = requireUid();
    const path = `users/${uid}/cards/${id}`;
    const ref = doc(db, "users", uid, "cards", id);
    let snap;
    try {
      snap = await getDoc(ref);
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, path);
    }
    if (!snap.exists()) {
      throw new ApiError(404, "Karte nicht gefunden.");
    }

    const updates: Partial<Card> = {};
    if (payload.status !== undefined) {
      if (payload.status !== "active" && payload.status !== "frozen") {
        throw new ApiError(400, "Ungültiger Kartenstatus.");
      }
      updates.status = payload.status;
    }
    for (const field of [
      "onlinePayments",
      "foreignPayments",
      "contactless",
      "applePay",
      "googlePay",
    ] as const) {
      if (payload[field] !== undefined) updates[field] = payload[field];
    }
    if (payload.dailyLimit !== undefined) {
      if (payload.dailyLimit < 250 || payload.dailyLimit > 10000) {
        throw new ApiError(400, "Ungültiges Tageslimit.");
      }
      updates.dailyLimit = payload.dailyLimit;
    }
    if (payload.monthlyLimit !== undefined) {
      if (payload.monthlyLimit < 250 || payload.monthlyLimit > 50000) {
        throw new ApiError(400, "Ungültiges Monatslimit.");
      }
      updates.monthlyLimit = payload.monthlyLimit;
    }
    if (payload.resetPin) {
      updates.pinLastChanged = todayIso();
    }

    const updatedCard: Card = { ...(snap.data() as Card), ...updates };
    try {
      await updateDoc(ref, updates as Record<string, unknown>);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
    return { card: updatedCard };
  },

  depot: async (): Promise<DepotResponse> => {
    const uid = requireUid();
    const [holdings, orders] = await Promise.all([
      listSubcollection<DepotHolding>(uid, "holdings"),
      listSubcollection<DepotOrder>(uid, "depotOrders"),
    ]);
    orders.sort((a, b) => b.executedAt.localeCompare(a.executedAt));

    const totalValue = round2(
      holdings.reduce((sum, h) => sum + h.quantity * h.currentPrice, 0)
    );
    const totalCost = round2(
      holdings.reduce((sum, h) => sum + h.quantity * h.avgBuyPrice, 0)
    );
    const totalGain = round2(totalValue - totalCost);
    const totalGainPct = totalCost > 0 ? round2((totalGain / totalCost) * 100) : 0;

    const base = Math.max(100, totalValue);
    const performance = [
      { date: "Jul", value: round2(base * 0.89) },
      { date: "Aug", value: round2(base * 0.91) },
      { date: "Sep", value: round2(base * 0.93) },
      { date: "Okt", value: round2(base * 0.96) },
      { date: "Nov", value: round2(base * 0.985) },
      { date: "Dez", value: totalValue },
    ];

    return {
      holdings,
      orders,
      totalValue,
      totalCost,
      totalGain,
      totalGainPct,
      performance,
    };
  },

  placeDepotOrder: async (payload: {
    holdingId: string;
    side: "buy" | "sell";
    quantity: number;
    accountId: string;
  }): Promise<{ order: DepotOrder }> => {
    const uid = requireUid();
    if (!Number.isFinite(payload.quantity) || payload.quantity <= 0) {
      throw new ApiError(400, "Bitte eine gültige Stückzahl eingeben.");
    }

    const holdingRef = doc(db, "users", uid, "holdings", payload.holdingId);
    const accountRef = doc(db, "users", uid, "accounts", payload.accountId);
    let holdingSnap;
    let accountSnap;
    try {
      [holdingSnap, accountSnap] = await Promise.all([getDoc(holdingRef), getDoc(accountRef)]);
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, `users/${uid}/holdings/${payload.holdingId}`);
    }

    if (!holdingSnap.exists()) {
      throw new ApiError(404, "Wertpapier nicht gefunden.");
    }
    if (!accountSnap.exists()) {
      throw new ApiError(404, "Verrechnungskonto nicht gefunden.");
    }

    const holding = holdingSnap.data() as DepotHolding;
    const account = accountSnap.data() as Account;
    const fee = 1.5;
    const gross = round2(payload.quantity * holding.currentPrice);
    const total = payload.side === "buy" ? round2(gross + fee) : round2(Math.max(0, gross - fee));

    if (payload.side === "buy" && account.availableBalance < total) {
      throw new ApiError(400, "Verfügbares Guthaben auf dem Girokonto reicht nicht aus.");
    }
    if (payload.side === "sell" && holding.quantity < payload.quantity) {
      throw new ApiError(400, "Nicht genügend Stücke im Depot vorhanden.");
    }

    const nextQty =
      payload.side === "buy"
        ? round2(holding.quantity + payload.quantity)
        : round2(holding.quantity - payload.quantity);
    const nextBalance =
      payload.side === "buy"
        ? round2(account.balance - total)
        : round2(account.balance + total);
    const nextAvailable =
      payload.side === "buy"
        ? round2(account.availableBalance - total)
        : round2(account.availableBalance + total);

    const order: DepotOrder = {
      id: makeId("ord"),
      holdingId: holding.id,
      isin: holding.isin,
      name: holding.name,
      side: payload.side,
      quantity: round2(payload.quantity),
      price: holding.currentPrice,
      fee,
      total,
      executedAt: new Date().toISOString(),
      accountId: account.id,
    };

    const date = todayIso();
    const tx: Transaction = {
      id: makeId("tx"),
      accountId: account.id,
      bookingDate: date,
      valutaDate: date,
      counterparty: `DKB Depot (${holding.shortName})`.slice(0, 140),
      purpose: `${payload.side === "buy" ? "Kauf" : "Verkauf"} ${payload.quantity}x ${holding.isin}`.slice(0, 280),
      amount: payload.side === "buy" ? -total : total,
      currency: "EUR",
      category: "investment",
      status: "booked",
      kind: "depot",
    };

    const batch = writeBatch(db);
    batch.update(holdingRef, { quantity: nextQty });
    batch.update(accountRef, { balance: nextBalance, availableBalance: nextAvailable });
    batch.set(doc(db, "users", uid, "depotOrders", order.id), order);
    batch.set(
      doc(db, "users", uid, "transactions", tx.id),
      stripUndefined(tx as unknown as Record<string, unknown>)
    );

    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `users/${uid}/depotOrders/${order.id}`);
    }

    return { order };
  },

  messages: async (): Promise<{ messages: MailboxMessage[]; unreadCount: number }> => {
    const uid = requireUid();
    const messages = await listSubcollection<MailboxMessage>(uid, "messages");
    messages.sort((a, b) => b.date.localeCompare(a.date));
    const unreadCount = messages.filter((m) => !m.read && !m.archived).length;
    return { messages, unreadCount };
  },

  updateMessage: async (
    id: string,
    payload: { read?: boolean; archived?: boolean }
  ): Promise<{ message: MailboxMessage; unreadCount: number }> => {
    const uid = requireUid();
    const path = `users/${uid}/messages/${id}`;
    const ref = doc(db, "users", uid, "messages", id);
    let snap;
    try {
      snap = await getDoc(ref);
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, path);
    }
    if (!snap.exists()) {
      throw new ApiError(404, "Nachricht nicht gefunden.");
    }

    const updates: Partial<MailboxMessage> = {};
    if (payload.read !== undefined) updates.read = payload.read;
    if (payload.archived !== undefined) updates.archived = payload.archived;

    const updated: MailboxMessage = { ...(snap.data() as MailboxMessage), ...updates };
    try {
      await updateDoc(ref, updates as Record<string, unknown>);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }

    const allMessages = await listSubcollection<MailboxMessage>(uid, "messages");
    const unreadCount = allMessages.filter((m) => !m.read && !m.archived).length;
    return { message: updated, unreadCount };
  },

  analytics: async (): Promise<AnalyticsResponse> => {
    const uid = requireUid();
    const transactions = await listSubcollection<Transaction>(uid, "transactions");
    const income = transactions.filter((t) => t.amount > 0);
    const expenses = transactions.filter((t) => t.amount < 0);
    const totalIncome = round2(income.reduce((sum, t) => sum + t.amount, 0));
    const totalExpenses = round2(expenses.reduce((sum, t) => sum + Math.abs(t.amount), 0));

    const monthlyTotals = new Map<string, { income: number; expenses: number }>();
    for (const t of transactions) {
      const month = t.bookingDate.slice(0, 7);
      const cur = monthlyTotals.get(month) ?? { income: 0, expenses: 0 };
      if (t.amount > 0) cur.income += t.amount;
      else cur.expenses += Math.abs(t.amount);
      monthlyTotals.set(month, cur);
    }

    const categoryTotals = new Map<TransactionCategory, { amount: number; count: number }>();
    for (const t of expenses) {
      const cur = categoryTotals.get(t.category) ?? { amount: 0, count: 0 };
      cur.amount += Math.abs(t.amount);
      cur.count += 1;
      categoryTotals.set(t.category, cur);
    }

    const categories: CategoryBreakdown[] = [...categoryTotals.entries()]
      .sort((a, b) => b[1].amount - a[1].amount)
      .map(([category, total]) => ({
        category,
        amount: round2(total.amount),
        percentage: totalExpenses ? round2((total.amount / totalExpenses) * 100) : 0,
        count: total.count,
      }));

    const netSavings = round2(totalIncome - totalExpenses);
    return {
      totalIncome,
      totalExpenses,
      netSavings,
      savingsRate: totalIncome ? round2((netSavings / totalIncome) * 100) : 0,
      monthly: [...monthlyTotals.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([month, total]) => ({
          month,
          income: round2(total.income),
          expenses: round2(total.expenses),
        })),
      categories,
    };
  },
};
