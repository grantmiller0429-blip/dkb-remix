import crypto from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";
import type {
  AnalyticsResponse,
  Card,
  CategoryBreakdown,
  DepotResponse,
  SavedRecipient,
  StandingOrder,
  Transaction,
  TransactionCategory,
  TransferPayload,
} from "../shared/types.ts";
import {
  clearSessionCookie,
  createSession,
  destroySession,
  formatIban,
  getAuthenticatedUser,
  isValidIban,
} from "./auth.ts";
import { getDb, resetDb, sanitizeUser, saveDb, verifyPassword } from "./db.ts";

const TRANSFER_2FA_THRESHOLD = 1000;
const CHALLENGE_TTL_MS = 1000 * 60 * 5;

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function completeTransfer(
  db: ReturnType<typeof getDb>,
  userId: string,
  payload: TransferPayload
): Transaction {
  const source = db.accounts.find((account) => account.id === payload.fromAccountId && account.userId === userId);
  if (!source) throw new Error("Auftraggeberkonto wurde nicht gefunden.");
  if (!Number.isFinite(payload.amount) || payload.amount <= 0) throw new Error("Bitte einen gültigen Betrag größer als 0 € eingeben.");
  if (source.availableBalance < payload.amount) throw new Error("Das verfügbare Guthaben reicht für diese Überweisung nicht aus.");

  const date = todayIso();
  const transactionId = `tx-${crypto.randomUUID()}`;
  const transaction: Transaction = {
    id: transactionId,
    accountId: source.id,
    bookingDate: date,
    valutaDate: date,
    counterparty: payload.mode === "internal" ? "Umbuchung" : (payload.recipient ?? "").trim(),
    counterpartyIban: payload.mode === "internal" ? undefined : formatIban(payload.iban ?? ""),
    purpose: payload.purpose.trim(),
    amount: -round2(payload.amount),
    currency: "EUR",
    category: payload.mode === "internal" ? "umbuchung" : "sonstiges",
    status: "booked",
    kind: payload.mode,
  };

  if (payload.mode === "internal") {
    const destination = db.accounts.find(
      (account) => account.id === payload.toAccountId && account.userId === userId
    );
    if (!destination || destination.id === source.id) throw new Error("Bitte ein anderes eigenes Zielkonto auswählen.");
    source.balance = round2(source.balance - payload.amount);
    source.availableBalance = round2(source.availableBalance - payload.amount);
    destination.balance = round2(destination.balance + payload.amount);
    destination.availableBalance = round2(destination.availableBalance + payload.amount);
    transaction.counterparty = destination.name;
    db.transactions.push(transaction, {
      ...transaction,
      id: `tx-${crypto.randomUUID()}`,
      accountId: destination.id,
      counterparty: source.name,
      counterpartyIban: source.iban,
      amount: round2(payload.amount),
    });
  } else {
    const iban = payload.iban?.trim() ?? "";
    if (!payload.recipient?.trim() || !isValidIban(iban)) {
      throw new Error("Bitte einen Empfänger und eine gültige IBAN eingeben.");
    }
    source.balance = round2(source.balance - payload.amount);
    source.availableBalance = round2(source.availableBalance - payload.amount);
    db.transactions.push(transaction);
  }

  saveDb(db);
  return transaction;
}

function sendJson(
  res: ServerResponse,
  status: number,
  data: unknown,
  extraHeaders?: Record<string, string | string[]>
): void {
  const payload = JSON.stringify(data);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    ...extraHeaders,
  });
  res.end(payload);
}

async function readJsonBody<T = Record<string, unknown>>(req: IncomingMessage): Promise<T> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let total = 0;
    req.on("data", (chunk: Buffer) => {
      total += chunk.length;
      if (total > 1024 * 1024) {
        reject(new Error("Payload too large"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      if (chunks.length === 0) {
        resolve({} as T);
        return;
      }
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString("utf-8")) as T);
      } catch {
        reject(new Error("Invalid JSON"));
      }
    });
    req.on("error", reject);
  });
}

export async function handleApiRequest(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const url = new URL(req.url ?? "/", `http://${req.headers.host ?? "localhost"}`);
  const pathname = url.pathname;
  const method = (req.method ?? "GET").toUpperCase();

  try {
    if (method === "GET" && pathname === "/api/health") {
      sendJson(res, 200, { status: "ok", service: "dkb-banking-api", timestamp: new Date().toISOString() });
      return;
    }

    if (method === "POST" && pathname === "/api/auth/login") {
      const body = await readJsonBody<{ loginName?: string; pin?: string; skip2fa?: boolean }>(req);
      const loginName = (body.loginName ?? "").trim().toLowerCase();
      const pin = body.pin ?? "";

      if (!loginName || !pin) {
        sendJson(res, 400, { error: "Bitte Anmeldename und Passwort/PIN eingeben." });
        return;
      }

      const db = getDb();
      const user = db.users.find((u) => u.loginName.toLowerCase() === loginName);
      const valid = user ? verifyPassword(pin, user.passwordSalt, user.passwordHash) : false;

      if (!user || !valid) {
        sendJson(res, 401, { error: "Anmeldedaten ungültig." });
        return;
      }

      // On serverless deployments, skip 2FA by default or honor skip2fa
      if (body.skip2fa !== false) {
        const { token, cookie } = createSession(user.id);
        sendJson(res, 200, { status: "authenticated", token, user: sanitizeUser(user) }, { "Set-Cookie": cookie });
        return;
      }

      const challengeId = `chl-${crypto.randomUUID().slice(0, 12)}`;
      const verificationCode = String(crypto.randomInt(10, 99));
      const now = Date.now();
      db.challenges = db.challenges.filter((c) => c.expiresAt > now);
      db.challenges.push({
        id: challengeId,
        type: "login",
        userId: user.id,
        summary: `Anmeldung im Web-Banking (${user.loginName})`,
        verificationCode,
        expiresAt: now + CHALLENGE_TTL_MS,
        status: "pending",
      });
      saveDb(db);

      sendJson(res, 200, {
        status: "requires_2fa",
        challengeId,
        verificationCode,
        expiresAt: now + CHALLENGE_TTL_MS,
        summary: `Anmeldung im Web-Banking (${user.loginName})`,
      });
      return;
    }

    if (method === "POST" && pathname === "/api/auth/approve-2fa") {
      const body = await readJsonBody<{ challengeId?: string; approve?: boolean }>(req);
      const db = getDb();
      const challenge = db.challenges.find((c) => c.id === body.challengeId && c.status === "pending" && c.expiresAt > Date.now());
      if (!challenge) {
        sendJson(res, 404, { error: "Freigabe-Anfrage abgelaufen oder nicht gefunden." });
        return;
      }

      if (body.approve === false) {
        challenge.status = "rejected";
        saveDb(db);
        sendJson(res, 200, { status: "rejected", message: "Freigabe wurde abgelehnt." });
        return;
      }

      if (challenge.type === "transfer") {
        const payload = challenge.payload as TransferPayload | undefined;
        if (!payload) {
          sendJson(res, 400, { error: "Überweisungsdaten fehlen." });
          return;
        }
        try {
          const transaction = completeTransfer(db, challenge.userId, payload);
          challenge.status = "approved";
          saveDb(db);
          sendJson(res, 200, {
            status: "completed",
            transaction,
            message: "Überweisung erfolgreich ausgeführt.",
          });
        } catch (err) {
          sendJson(res, 400, {
            error: err instanceof Error ? err.message : "Überweisung fehlgeschlagen.",
          });
        }
        return;
      }

      challenge.status = "approved";
      saveDb(db);

      if (challenge.type === "login") {
        const user = db.users.find((u) => u.id === challenge.userId);
        if (!user) {
          sendJson(res, 404, { error: "Benutzer nicht gefunden." });
          return;
        }
        const { token, cookie } = createSession(user.id);
        sendJson(res, 200, { status: "authenticated", token, user: sanitizeUser(user) }, { "Set-Cookie": cookie });
        return;
      }

      sendJson(res, 200, { status: "approved" });
      return;
    }

    if (method === "POST" && pathname === "/api/auth/logout") {
      destroySession(req);
      sendJson(res, 200, { ok: true }, { "Set-Cookie": clearSessionCookie() });
      return;
    }

    const user = getAuthenticatedUser(req);
    if (!user) {
      sendJson(res, 401, { error: "Nicht angemeldet. Bitte erneut anmelden." });
      return;
    }

    if (method === "GET" && pathname === "/api/auth/me") {
      const db = getDb();
      const unreadMessages = db.messages.filter((m) => !m.read && !m.archived).length;
      sendJson(res, 200, { user: sanitizeUser(user), unreadMessages });
      return;
    }

    if (method === "POST" && pathname === "/api/reset") {
      resetDb();
      const token = createSession(user.id).token;
      sendJson(res, 200, { ok: true, token, message: "Daten zurückgesetzt." });
      return;
    }

    const db = getDb();
    const userAccountIds = new Set(db.accounts.filter((account) => account.userId === user.id).map((account) => account.id));

    if (method === "GET" && pathname === "/api/accounts") {
      const accounts = db.accounts.filter((a) => a.userId === user.id);
      const totalLiquidity = round2(accounts.reduce((sum, a) => sum + a.balance, 0));
      sendJson(res, 200, { accounts, totalLiquidity, totalAssets: totalLiquidity, depotValue: 0, depotGain: 0, depotGainPct: 0 });
      return;
    }

    if (method === "GET" && pathname === "/api/recipients") {
      const recipients: SavedRecipient[] = user.id === "usr-bank-1" ? db.savedRecipients : [];
      sendJson(res, 200, { recipients });
      return;
    }

    if (method === "GET" && pathname === "/api/standing-orders") {
      const standingOrders = db.standingOrders.filter((order) => userAccountIds.has(order.accountId));
      sendJson(res, 200, { standingOrders });
      return;
    }

    if (method === "POST" && pathname === "/api/transfers") {
      const payload = await readJsonBody<TransferPayload>(req);
      if (!["sepa", "instant", "internal"].includes(payload.mode)) {
        sendJson(res, 400, { error: "Ungültige Überweisungsart." });
        return;
      }
      const source = db.accounts.find((account) => account.id === payload.fromAccountId && account.userId === user.id);
      if (!source) {
        sendJson(res, 400, { error: "Auftraggeberkonto wurde nicht gefunden." });
        return;
      }
      if (!Number.isFinite(payload.amount) || payload.amount <= 0) {
        sendJson(res, 400, { error: "Bitte einen gültigen Betrag größer als 0 € eingeben." });
        return;
      }
      if (source.availableBalance < payload.amount) {
        sendJson(res, 400, { error: "Das verfügbare Guthaben reicht für diese Überweisung nicht aus." });
        return;
      }
      if (payload.mode === "internal") {
        const destination = db.accounts.find(
          (account) => account.id === payload.toAccountId && account.userId === user.id
        );
        if (!destination || destination.id === source.id) {
          sendJson(res, 400, { error: "Bitte ein anderes eigenes Zielkonto auswählen." });
          return;
        }
      } else if (!payload.recipient?.trim() || !isValidIban(payload.iban ?? "")) {
        sendJson(res, 400, { error: "Bitte einen Empfänger und eine gültige IBAN eingeben." });
        return;
      }

      if (payload.amount >= TRANSFER_2FA_THRESHOLD) {
        const challengeId = `chl-${crypto.randomUUID().slice(0, 12)}`;
        const now = Date.now();
        const verificationCode = String(crypto.randomInt(10, 99));
        db.challenges = db.challenges.filter((challenge) => challenge.expiresAt > now);
        db.challenges.push({
          id: challengeId,
          type: "transfer",
          userId: user.id,
          summary: `${payload.mode === "instant" ? "Echtzeit-Überweisung" : payload.mode === "internal" ? "Umbuchung" : "SEPA-Überweisung"} über ${payload.amount.toFixed(2).replace(".", ",")} €`,
          verificationCode,
          expiresAt: now + CHALLENGE_TTL_MS,
          status: "pending",
          payload,
        });
        saveDb(db);
        sendJson(res, 200, {
          status: "requires_2fa",
          challengeId,
          verificationCode,
          expiresAt: now + CHALLENGE_TTL_MS,
          summary: `${payload.mode === "instant" ? "Echtzeit-Überweisung" : payload.mode === "internal" ? "Umbuchung" : "SEPA-Überweisung"} über ${payload.amount.toFixed(2).replace(".", ",")} €`,
        });
        return;
      }

      try {
        const transaction = completeTransfer(db, user.id, payload);
        sendJson(res, 200, {
          status: "completed",
          transaction,
          message: payload.mode === "instant" ? "Echtzeit-Überweisung erfolgreich ausgeführt." : "Überweisung erfolgreich ausgeführt.",
        });
      } catch (err) {
        sendJson(res, 400, { error: err instanceof Error ? err.message : "Überweisung fehlgeschlagen." });
      }
      return;
    }

    if (method === "GET" && pathname === "/api/cards") {
      const cards = db.cards.filter((card) => userAccountIds.has(card.accountId));
      sendJson(res, 200, { cards });
      return;
    }

    const cardPath = pathname.match(/^\/api\/cards\/([^/]+)$/);
    if (method === "PATCH" && cardPath) {
      const cardId = decodeURIComponent(cardPath[1]);
      const card = db.cards.find((item) => item.id === cardId && userAccountIds.has(item.accountId));
      if (!card) {
        sendJson(res, 404, { error: "Karte nicht gefunden." });
        return;
      }

      const body = await readJsonBody<{
        status?: Card["status"];
        onlinePayments?: boolean;
        foreignPayments?: boolean;
        contactless?: boolean;
        applePay?: boolean;
        googlePay?: boolean;
        dailyLimit?: number;
        monthlyLimit?: number;
        resetPin?: boolean;
      }>(req);
      const updates: Partial<Card> = {};

      if (body.status !== undefined) {
        if (body.status !== "active" && body.status !== "frozen") {
          sendJson(res, 400, { error: "Ungültiger Kartenstatus." });
          return;
        }
        updates.status = body.status;
      }

      for (const field of ["onlinePayments", "foreignPayments", "contactless", "applePay", "googlePay"] as const) {
        if (body[field] !== undefined) {
          if (typeof body[field] !== "boolean") {
            sendJson(res, 400, { error: "Ungültige Karteneinstellung." });
            return;
          }
          updates[field] = body[field];
        }
      }

      for (const [field, max] of [["dailyLimit", 10000], ["monthlyLimit", 50000]] as const) {
        const value = body[field];
        if (value !== undefined) {
          if (typeof value !== "number" || !Number.isFinite(value) || value < 250 || value > max) {
            sendJson(res, 400, { error: "Ungültiges Kartenlimit." });
            return;
          }
          updates[field] = value;
        }
      }

      if (body.resetPin !== undefined && typeof body.resetPin !== "boolean") {
        sendJson(res, 400, { error: "Ungültige PIN-Aktualisierung." });
        return;
      }
      if (body.resetPin) updates.pinLastChanged = todayIso();

      Object.assign(card, updates);
      saveDb(db);
      sendJson(res, 200, { card });
      return;
    }

    if (method === "GET" && pathname === "/api/transactions") {
      const items = db.transactions.filter((t) => userAccountIds.has(t.accountId));
      sendJson(res, 200, { transactions: items, total: items.length });
      return;
    }

    if (method === "GET" && pathname === "/api/analytics") {
      const transactions = db.transactions.filter((transaction) => userAccountIds.has(transaction.accountId));
      const income = transactions.filter((transaction) => transaction.amount > 0);
      const expenses = transactions.filter((transaction) => transaction.amount < 0);
      const totalIncome = round2(income.reduce((sum, transaction) => sum + transaction.amount, 0));
      const totalExpenses = round2(expenses.reduce((sum, transaction) => sum + Math.abs(transaction.amount), 0));
      const monthlyTotals = new Map<string, { income: number; expenses: number }>();
      for (const transaction of transactions) {
        const month = transaction.bookingDate.slice(0, 7);
        const total = monthlyTotals.get(month) ?? { income: 0, expenses: 0 };
        if (transaction.amount > 0) total.income += transaction.amount;
        else total.expenses += Math.abs(transaction.amount);
        monthlyTotals.set(month, total);
      }
      const categoryTotals = new Map<TransactionCategory, { amount: number; count: number }>();
      for (const transaction of expenses) {
        const total = categoryTotals.get(transaction.category) ?? { amount: 0, count: 0 };
        total.amount += Math.abs(transaction.amount);
        total.count += 1;
        categoryTotals.set(transaction.category, total);
      }
      const categories: CategoryBreakdown[] = [...categoryTotals.entries()].map(([category, total]) => ({
        category,
        amount: round2(total.amount),
        percentage: totalExpenses ? round2((total.amount / totalExpenses) * 100) : 0,
        count: total.count,
      }));
      const netSavings = round2(totalIncome - totalExpenses);
      const result: AnalyticsResponse = {
        totalIncome,
        totalExpenses,
        netSavings,
        savingsRate: totalIncome ? round2((netSavings / totalIncome) * 100) : 0,
        monthly: [...monthlyTotals.entries()]
          .sort(([left], [right]) => left.localeCompare(right))
          .map(([month, total]) => ({
            month,
            income: round2(total.income),
            expenses: round2(total.expenses),
          })),
        categories,
      };
      sendJson(res, 200, result);
      return;
    }

    sendJson(res, 404, { error: "Endpoint nicht gefunden." });
  } catch (err) {
    console.error(err);
    if (!res.headersSent) {
      sendJson(res, 500, { error: "Interner Serverfehler." });
    }
  }
}
