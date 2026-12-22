import crypto from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";
import type {
  AnalyticsResponse,
  CategoryBreakdown,
  DepotResponse,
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
import { DEMO_LOGIN_NAME, DEMO_PIN, getDb, resetDb, sanitizeUser, saveDb, verifyPassword } from "./db.ts";

const TRANSFER_2FA_THRESHOLD = 1000;
const CHALLENGE_TTL_MS = 1000 * 60 * 5; // 5 minutes

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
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
    "X-DKB-Demo-Mode": "true",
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

function computeDepotMetrics() {
  const db = getDb();
  const totalValue = round2(
    db.holdings.reduce((sum, h) => sum + h.quantity * h.currentPrice, 0)
  );
  const totalCost = round2(
    db.holdings.reduce((sum, h) => sum + h.quantity * h.avgBuyPrice, 0)
  );
  const totalGain = round2(totalValue - totalCost);
  const totalGainPct = totalCost > 0 ? round2((totalGain / totalCost) * 100) : 0;
  return { totalValue, totalCost, totalGain, totalGainPct };
}

function executeTransfer(
  userId: string,
  payload: TransferPayload
): { ok: true; transaction: Transaction; message: string } | { ok: false; status: number; error: string } {
  const db = getDb();
  const from = db.accounts.find((a) => a.id === payload.fromAccountId && a.userId === userId);
  if (!from) {
    return { ok: false, status: 404, error: "Quellkonto wurde nicht gefunden." };
  }

  const amount = round2(Number(payload.amount));
  if (!Number.isFinite(amount) || amount <= 0) {
    return { ok: false, status: 400, error: "Bitte einen gültigen Betrag größer als 0 € eingeben." };
  }
  if (amount > 50000) {
    return { ok: false, status: 400, error: "Demo-Tageslimit überschritten (max. 50.000,00 €)." };
  }
  if (amount > from.availableBalance) {
    return { ok: false, status: 400, error: "Nicht genügend verfügbarer Betrag auf dem Quellkonto." };
  }

  const purpose = (payload.purpose ?? "").trim() || "Überweisung";
  const date = todayIso();

  if (payload.mode === "internal") {
    const target = db.accounts.find((a) => a.id === payload.toAccountId && a.userId === userId);
    if (!target) {
      return { ok: false, status: 404, error: "Zielkonto wurde nicht gefunden." };
    }
    if (target.id === from.id) {
      return { ok: false, status: 400, error: "Quell- und Zielkonto dürfen nicht identisch sein." };
    }

    from.balance = round2(from.balance - amount);
    from.availableBalance = round2(from.availableBalance - amount);
    target.balance = round2(target.balance + amount);
    target.availableBalance = round2(target.availableBalance + amount);

    const outTx: Transaction = {
      id: `tx-${crypto.randomUUID().slice(0, 8)}`,
      accountId: from.id,
      bookingDate: date,
      valutaDate: date,
      counterparty: `Umbuchung auf ${target.name}`,
      counterpartyIban: target.iban,
      counterpartyBic: target.bic,
      purpose,
      amount: -amount,
      currency: "EUR",
      category: "umbuchung",
      status: "booked",
      kind: "internal",
    };

    const inTx: Transaction = {
      id: `tx-${crypto.randomUUID().slice(0, 8)}`,
      accountId: target.id,
      bookingDate: date,
      valutaDate: date,
      counterparty: `Umbuchung von ${from.name}`,
      counterpartyIban: from.iban,
      counterpartyBic: from.bic,
      purpose,
      amount,
      currency: "EUR",
      category: "umbuchung",
      status: "booked",
      kind: "internal",
    };

    db.transactions.unshift(inTx, outTx);
    saveDb(db);
    return {
      ok: true,
      transaction: outTx,
      message: `Umbuchung über ${amount.toFixed(2).replace(".", ",")} € auf ${target.name} ausgeführt.`,
    };
  }

  const recipient = (payload.recipient ?? "").trim();
  const rawIban = (payload.iban ?? "").trim();
  if (!recipient) {
    return { ok: false, status: 400, error: "Bitte einen Empfängernamen angeben." };
  }
  if (!isValidIban(rawIban)) {
    return { ok: false, status: 400, error: "Ungültige IBAN. Bitte Prüfziffer und Format überprüfen." };
  }

  const cleanIban = formatIban(rawIban);
  from.balance = round2(from.balance - amount);
  from.availableBalance = round2(from.availableBalance - amount);

  const tx: Transaction = {
    id: `tx-${crypto.randomUUID().slice(0, 8)}`,
    accountId: from.id,
    bookingDate: date,
    valutaDate: date,
    counterparty: recipient,
    counterpartyIban: cleanIban,
    counterpartyBic: (payload.bic ?? "BYLADEM1001").trim().toUpperCase(),
    purpose,
    amount: -amount,
    currency: "EUR",
    category: "sonstiges",
    status: payload.mode === "instant" ? "booked" : "pending",
    kind: payload.mode === "instant" ? "instant" : "sepa",
  };

  db.transactions.unshift(tx);

  // Add to saved recipients if new
  const exists = db.savedRecipients.some(
    (r) => r.iban.replace(/\s+/g, "").toUpperCase() === cleanIban.replace(/\s+/g, "").toUpperCase()
  );
  if (!exists) {
    db.savedRecipients.unshift({
      id: `rec-${crypto.randomUUID().slice(0, 8)}`,
      name: recipient,
      iban: cleanIban,
      bic: tx.counterpartyBic ?? "BYLADEM1001",
    });
  }

  saveDb(db);
  return {
    ok: true,
    transaction: tx,
    message:
      payload.mode === "instant"
        ? `Echtzeit-Überweisung an ${recipient} sofort ausgeführt.`
        : `SEPA-Überweisung an ${recipient} erfolgreich übermittelt.`,
  };
}

function buildAnalytics(userId: string): AnalyticsResponse {
  const db = getDb();
  const userAccountIds = new Set(db.accounts.filter((a) => a.userId === userId).map((a) => a.id));
  const txs = db.transactions.filter((t) => userAccountIds.has(t.accountId));

  let totalIncome = 0;
  let totalExpenses = 0;
  const byCategory = new Map<TransactionCategory, { amount: number; count: number }>();

  for (const tx of txs) {
    if (tx.category === "umbuchung") continue;
    if (tx.amount > 0) {
      totalIncome += tx.amount;
    } else {
      const abs = Math.abs(tx.amount);
      totalExpenses += abs;
      const prev = byCategory.get(tx.category) ?? { amount: 0, count: 0 };
      byCategory.set(tx.category, { amount: round2(prev.amount + abs), count: prev.count + 1 });
    }
  }

  totalIncome = round2(totalIncome);
  totalExpenses = round2(totalExpenses);
  const netSavings = round2(totalIncome - totalExpenses);
  const savingsRate = totalIncome > 0 ? round2((netSavings / totalIncome) * 100) : 0;

  const categories: CategoryBreakdown[] = Array.from(byCategory.entries())
    .map(([category, v]) => ({
      category,
      amount: v.amount,
      percentage: totalExpenses > 0 ? round2((v.amount / totalExpenses) * 100) : 0,
      count: v.count,
    }))
    .sort((a, b) => b.amount - a.amount);

  const monthly = [
    { month: "Jul", income: 3420, expenses: 2140 },
    { month: "Aug", income: 3420, expenses: 2480 },
    { month: "Sep", income: 3496, expenses: 2050 },
    { month: "Okt", income: 3420, expenses: 2295 },
    { month: "Nov", income: 3680, expenses: 2610 },
    { month: "Dez", income: totalIncome || 4270, expenses: totalExpenses || 2587 },
  ];

  return { totalIncome, totalExpenses, netSavings, savingsRate, monthly, categories };
}

export async function handleApiRequest(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const url = new URL(req.url ?? "/", `http://${req.headers.host ?? "localhost"}`);
  const pathname = url.pathname;
  const method = (req.method ?? "GET").toUpperCase();

  try {
    // Health check
    if (method === "GET" && pathname === "/api/health") {
      sendJson(res, 200, {
        status: "ok",
        service: "dkb-remix-demo-api",
        demoMode: true,
        timestamp: new Date().toISOString(),
      });
      return;
    }

    // Auth: Login (starts simulated 2FA push challenge)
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

      // In demo mode, accept demo.dkb / 123456 with real scrypt verification
      // Also allow clear helpful message if wrong credentials entered
      const valid = user
        ? verifyPassword(pin, user.passwordSalt, user.passwordHash)
        : false;

      if (!user || !valid) {
        sendJson(res, 401, {
          error: `Anmeldedaten ungültig. Für den Demo-Zugang nutze: ${DEMO_LOGIN_NAME} / ${DEMO_PIN}`,
        });
        return;
      }

      if (body.skip2fa) {
        const { token, cookie } = createSession(user.id);
        sendJson(
          res,
          200,
          { status: "authenticated", token, user: sanitizeUser(user) },
          { "Set-Cookie": cookie }
        );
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

    // Auth: Approve/Reject 2FA push challenge
    if (method === "POST" && pathname === "/api/auth/approve-2fa") {
      const body = await readJsonBody<{ challengeId?: string; approve?: boolean }>(req);
      const db = getDb();
      const challenge = db.challenges.find(
        (c) => c.id === body.challengeId && c.status === "pending" && c.expiresAt > Date.now()
      );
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

      challenge.status = "approved";
      saveDb(db);

      if (challenge.type === "login") {
        const user = db.users.find((u) => u.id === challenge.userId);
        if (!user) {
          sendJson(res, 404, { error: "Benutzer nicht gefunden." });
          return;
        }
        const { token, cookie } = createSession(user.id);
        sendJson(
          res,
          200,
          { status: "authenticated", token, user: sanitizeUser(user) },
          { "Set-Cookie": cookie }
        );
        return;
      }

      if (challenge.type === "transfer" && challenge.payload) {
        const result = executeTransfer(challenge.userId, challenge.payload as TransferPayload);
        if (!result.ok) {
          sendJson(res, result.status, { error: result.error });
          return;
        }
        sendJson(res, 200, {
          status: "completed",
          transaction: result.transaction,
          message: result.message,
        });
        return;
      }

      sendJson(res, 200, { status: "approved" });
      return;
    }

    // Auth: Logout
    if (method === "POST" && pathname === "/api/auth/logout") {
      destroySession(req);
      sendJson(res, 200, { ok: true }, { "Set-Cookie": clearSessionCookie() });
      return;
    }

    // Protected routes below
    const user = getAuthenticatedUser(req);
    if (!user) {
      sendJson(res, 401, { error: "Nicht angemeldet. Bitte erneut anmelden." });
      return;
    }

    // Auth: Current user
    if (method === "GET" && pathname === "/api/auth/me") {
      const db = getDb();
      const unreadMessages = db.messages.filter((m) => !m.read && !m.archived).length;
      sendJson(res, 200, {
        user: sanitizeUser(user),
        unreadMessages,
        demoMode: true,
      });
      return;
    }

    // Profile update
    if (method === "PATCH" && pathname === "/api/profile") {
      const body = await readJsonBody<{
        fullName?: string;
        email?: string;
        phone?: string;
        preferences?: Partial<typeof user.preferences>;
      }>(req);
      const db = getDb();
      const stored = db.users.find((u) => u.id === user.id);
      if (!stored) {
        sendJson(res, 404, { error: "Benutzer nicht gefunden." });
        return;
      }
      if (typeof body.fullName === "string" && body.fullName.trim()) {
        stored.fullName = body.fullName.trim().slice(0, 80);
      }
      if (typeof body.email === "string" && body.email.includes("@")) {
        stored.email = body.email.trim().slice(0, 120);
      }
      if (typeof body.phone === "string" && body.phone.trim()) {
        stored.phone = body.phone.trim().slice(0, 40);
      }
      if (body.preferences) {
        stored.preferences = { ...stored.preferences, ...body.preferences };
      }
      saveDb(db);
      sendJson(res, 200, { user: sanitizeUser(stored) });
      return;
    }

    // Accounts list & summary
    if (method === "GET" && pathname === "/api/accounts") {
      const db = getDb();
      const accounts = db.accounts.filter((a) => a.userId === user.id);
      const totalLiquidity = round2(accounts.reduce((sum, a) => sum + a.balance, 0));
      const depot = computeDepotMetrics();
      const totalAssets = round2(totalLiquidity + depot.totalValue);
      sendJson(res, 200, {
        accounts,
        totalLiquidity,
        totalAssets,
        depotValue: depot.totalValue,
        depotGain: depot.totalGain,
        depotGainPct: depot.totalGainPct,
      });
      return;
    }

    // Rename account
    const accountMatch = pathname.match(/^\/api\/accounts\/([^/]+)$/);
    if (method === "PATCH" && accountMatch) {
      const body = await readJsonBody<{ name?: string }>(req);
      const db = getDb();
      const account = db.accounts.find((a) => a.id === accountMatch[1] && a.userId === user.id);
      if (!account) {
        sendJson(res, 404, { error: "Konto nicht gefunden." });
        return;
      }
      const name = (body.name ?? "").trim();
      if (!name || name.length > 40) {
        sendJson(res, 400, { error: "Bitte einen Kontonamen zwischen 1 und 40 Zeichen wählen." });
        return;
      }
      account.name = name;
      saveDb(db);
      sendJson(res, 200, { account });
      return;
    }

    // Transactions list with search/filter
    if (method === "GET" && pathname === "/api/transactions") {
      const db = getDb();
      const userAccountIds = new Set(db.accounts.filter((a) => a.userId === user.id).map((a) => a.id));
      const accountId = url.searchParams.get("accountId") ?? "";
      const category = url.searchParams.get("category") ?? "";
      const direction = url.searchParams.get("direction") ?? "";
      const q = (url.searchParams.get("q") ?? "").trim().toLowerCase();
      const limit = Math.min(Number(url.searchParams.get("limit") ?? 200) || 200, 500);

      let items = db.transactions.filter((t) => userAccountIds.has(t.accountId));
      if (accountId && accountId !== "all") {
        items = items.filter((t) => t.accountId === accountId);
      }
      if (category && category !== "all") {
        items = items.filter((t) => t.category === category);
      }
      if (direction === "in") {
        items = items.filter((t) => t.amount > 0);
      } else if (direction === "out") {
        items = items.filter((t) => t.amount < 0);
      }
      if (q) {
        items = items.filter(
          (t) =>
            t.counterparty.toLowerCase().includes(q) ||
            t.purpose.toLowerCase().includes(q) ||
            t.category.toLowerCase().includes(q) ||
            (t.counterpartyIban ?? "").toLowerCase().includes(q)
        );
      }

      items = [...items].sort((a, b) => b.bookingDate.localeCompare(a.bookingDate));
      sendJson(res, 200, { transactions: items.slice(0, limit), total: items.length });
      return;
    }

    // Saved recipients
    if (method === "GET" && pathname === "/api/recipients") {
      const db = getDb();
      sendJson(res, 200, { recipients: db.savedRecipients });
      return;
    }

    // Transfers (SEPA, Instant, Internal)
    if (method === "POST" && pathname === "/api/transfers") {
      const body = await readJsonBody<TransferPayload>(req);
      const amount = round2(Number(body.amount));
      const needs2fa = body.mode !== "internal" && amount >= TRANSFER_2FA_THRESHOLD;

      if (needs2fa) {
        const db = getDb();
        const from = db.accounts.find((a) => a.id === body.fromAccountId && a.userId === user.id);
        if (!from) {
          sendJson(res, 404, { error: "Quellkonto nicht gefunden." });
          return;
        }
        if (!body.recipient?.trim()) {
          sendJson(res, 400, { error: "Bitte einen Empfängernamen angeben." });
          return;
        }
        if (!isValidIban(body.iban ?? "")) {
          sendJson(res, 400, { error: "Ungültige IBAN. Bitte Prüfziffer und Format überprüfen." });
          return;
        }
        if (amount > from.availableBalance) {
          sendJson(res, 400, { error: "Nicht genügend verfügbarer Betrag auf dem Quellkonto." });
          return;
        }

        const challengeId = `chl-${crypto.randomUUID().slice(0, 12)}`;
        const verificationCode = String(crypto.randomInt(10, 99));
        const now = Date.now();
        db.challenges = db.challenges.filter((c) => c.expiresAt > now);
        db.challenges.push({
          id: challengeId,
          type: "transfer",
          userId: user.id,
          summary: `${body.mode === "instant" ? "Echtzeit-Überweisung" : "SEPA-Überweisung"}: ${amount.toFixed(2).replace(".", ",")} € an ${body.recipient.trim()}`,
          verificationCode,
          expiresAt: now + CHALLENGE_TTL_MS,
          status: "pending",
          payload: body,
        });
        saveDb(db);

        sendJson(res, 202, {
          status: "requires_2fa",
          challengeId,
          verificationCode,
          expiresAt: now + CHALLENGE_TTL_MS,
          summary: `${amount.toFixed(2).replace(".", ",")} € an ${body.recipient.trim()}`,
        });
        return;
      }

      const result = executeTransfer(user.id, body);
      if (!result.ok) {
        sendJson(res, result.status, { error: result.error });
        return;
      }
      sendJson(res, 201, {
        status: "completed",
        transaction: result.transaction,
        message: result.message,
      });
      return;
    }

    // Standing orders CRUD
    if (method === "GET" && pathname === "/api/standing-orders") {
      const db = getDb();
      sendJson(res, 200, { standingOrders: db.standingOrders });
      return;
    }

    if (method === "POST" && pathname === "/api/standing-orders") {
      const body = await readJsonBody<{
        accountId?: string;
        recipient?: string;
        iban?: string;
        amount?: number;
        purpose?: string;
        interval?: StandingOrder["interval"];
        executionDay?: number;
      }>(req);

      const amount = round2(Number(body.amount));
      if (!body.recipient?.trim() || !isValidIban(body.iban ?? "") || !Number.isFinite(amount) || amount <= 0) {
        sendJson(res, 400, { error: "Bitte Empfänger, gültige IBAN und positiven Betrag angeben." });
        return;
      }

      const executionDay = Math.min(28, Math.max(1, Number(body.executionDay) || 1));
      const nextDate = new Date();
      nextDate.setMonth(nextDate.getMonth() + 1);
      nextDate.setDate(executionDay);

      const db = getDb();
      const order: StandingOrder = {
        id: `so-${crypto.randomUUID().slice(0, 8)}`,
        accountId: body.accountId || "acc-giro",
        recipient: body.recipient.trim(),
        iban: formatIban(body.iban ?? ""),
        amount,
        purpose: (body.purpose ?? "Dauerauftrag").trim(),
        interval: body.interval ?? "monthly",
        executionDay,
        nextExecution: nextDate.toISOString().slice(0, 10),
        status: "active",
      };
      db.standingOrders.unshift(order);
      saveDb(db);
      sendJson(res, 201, { standingOrder: order });
      return;
    }

    const soMatch = pathname.match(/^\/api\/standing-orders\/([^/]+)$/);
    if (soMatch) {
      const db = getDb();
      const idx = db.standingOrders.findIndex((s) => s.id === soMatch[1]);
      if (idx === -1) {
        sendJson(res, 404, { error: "Dauerauftrag nicht gefunden." });
        return;
      }
      if (method === "PATCH") {
        const body = await readJsonBody<Partial<StandingOrder>>(req);
        if (body.status === "active" || body.status === "paused") {
          db.standingOrders[idx].status = body.status;
        }
        if (typeof body.amount === "number" && body.amount > 0) {
          db.standingOrders[idx].amount = round2(body.amount);
        }
        if (typeof body.purpose === "string") {
          db.standingOrders[idx].purpose = body.purpose.trim();
        }
        saveDb(db);
        sendJson(res, 200, { standingOrder: db.standingOrders[idx] });
        return;
      }
      if (method === "DELETE") {
        db.standingOrders.splice(idx, 1);
        saveDb(db);
        sendJson(res, 200, { ok: true });
        return;
      }
    }

    // Cards
    if (method === "GET" && pathname === "/api/cards") {
      const db = getDb();
      sendJson(res, 200, { cards: db.cards });
      return;
    }

    const cardMatch = pathname.match(/^\/api\/cards\/([^/]+)$/);
    if (method === "PATCH" && cardMatch) {
      const body = await readJsonBody<{
        status?: "active" | "frozen";
        onlinePayments?: boolean;
        foreignPayments?: boolean;
        contactless?: boolean;
        applePay?: boolean;
        googlePay?: boolean;
        dailyLimit?: number;
        monthlyLimit?: number;
        resetPin?: boolean;
      }>(req);
      const db = getDb();
      const card = db.cards.find((c) => c.id === cardMatch[1]);
      if (!card) {
        sendJson(res, 404, { error: "Karte nicht gefunden." });
        return;
      }

      if (body.status === "active" || body.status === "frozen") card.status = body.status;
      if (typeof body.onlinePayments === "boolean") card.onlinePayments = body.onlinePayments;
      if (typeof body.foreignPayments === "boolean") card.foreignPayments = body.foreignPayments;
      if (typeof body.contactless === "boolean") card.contactless = body.contactless;
      if (typeof body.applePay === "boolean") card.applePay = body.applePay;
      if (typeof body.googlePay === "boolean") card.googlePay = body.googlePay;
      if (typeof body.dailyLimit === "number" && body.dailyLimit >= 100 && body.dailyLimit <= 10000) {
        card.dailyLimit = Math.round(body.dailyLimit);
      }
      if (typeof body.monthlyLimit === "number" && body.monthlyLimit >= 500 && body.monthlyLimit <= 25000) {
        card.monthlyLimit = Math.round(body.monthlyLimit);
      }
      if (body.resetPin) {
        card.pinLastChanged = todayIso();
      }
      saveDb(db);
      sendJson(res, 200, { card });
      return;
    }

    // Depot
    if (method === "GET" && pathname === "/api/depot") {
      const db = getDb();
      const metrics = computeDepotMetrics();
      const performance = [
        { date: "Jul", value: round2(metrics.totalValue * 0.87) },
        { date: "Aug", value: round2(metrics.totalValue * 0.89) },
        { date: "Sep", value: round2(metrics.totalValue * 0.91) },
        { date: "Okt", value: round2(metrics.totalValue * 0.94) },
        { date: "Nov", value: round2(metrics.totalValue * 0.97) },
        { date: "Dez", value: metrics.totalValue },
      ];
      const payload: DepotResponse = {
        holdings: db.holdings,
        orders: db.depotOrders,
        ...metrics,
        performance,
      };
      sendJson(res, 200, payload);
      return;
    }

    if (method === "POST" && pathname === "/api/depot/orders") {
      const body = await readJsonBody<{
        holdingId?: string;
        side?: "buy" | "sell";
        quantity?: number;
        accountId?: string;
      }>(req);
      const db = getDb();
      const holding = db.holdings.find((h) => h.id === body.holdingId);
      const account = db.accounts.find(
        (a) => a.id === (body.accountId || "acc-giro") && a.userId === user.id
      );
      if (!holding || !account) {
        sendJson(res, 404, { error: "Wertpapier oder Verrechnungskonto nicht gefunden." });
        return;
      }

      const quantity = round2(Number(body.quantity));
      if (!Number.isFinite(quantity) || quantity <= 0) {
        sendJson(res, 400, { error: "Bitte eine gültige Stückzahl größer als 0 eingeben." });
        return;
      }

      const fee = 1.5;
      const gross = round2(quantity * holding.currentPrice);
      const side: "buy" | "sell" = body.side === "sell" ? "sell" : "buy";

      if (side === "buy") {
        const total = round2(gross + fee);
        if (total > account.availableBalance) {
          sendJson(res, 400, { error: "Nicht genügend Deckung auf dem Verrechnungskonto." });
          return;
        }
        const totalCostBefore = holding.quantity * holding.avgBuyPrice;
        holding.quantity = round2(holding.quantity + quantity);
        holding.avgBuyPrice = round2((totalCostBefore + gross) / holding.quantity);
        account.balance = round2(account.balance - total);
        account.availableBalance = round2(account.availableBalance - total);

        const order = {
          id: `ord-${crypto.randomUUID().slice(0, 8)}`,
          holdingId: holding.id,
          isin: holding.isin,
          name: holding.name,
          side,
          quantity,
          price: holding.currentPrice,
          fee,
          total,
          executedAt: new Date().toISOString(),
          accountId: account.id,
        };
        db.depotOrders.unshift(order);
        db.transactions.unshift({
          id: `tx-${crypto.randomUUID().slice(0, 8)}`,
          accountId: account.id,
          bookingDate: todayIso(),
          valutaDate: todayIso(),
          counterparty: "DKB Depot Order",
          purpose: `Kauf ${quantity}x ${holding.shortName} (${holding.isin})`,
          amount: -total,
          currency: "EUR",
          category: "investment",
          status: "booked",
          kind: "depot",
        });
        saveDb(db);
        sendJson(res, 201, { order, holding, account });
        return;
      }

      if (quantity > holding.quantity) {
        sendJson(res, 400, { error: "Verkaufsmenge übersteigt Ihren aktuellen Bestand." });
        return;
      }
      const total = round2(Math.max(0, gross - fee));
      holding.quantity = round2(holding.quantity - quantity);
      account.balance = round2(account.balance + total);
      account.availableBalance = round2(account.availableBalance + total);

      const order = {
        id: `ord-${crypto.randomUUID().slice(0, 8)}`,
        holdingId: holding.id,
        isin: holding.isin,
        name: holding.name,
        side,
        quantity,
        price: holding.currentPrice,
        fee,
        total,
        executedAt: new Date().toISOString(),
        accountId: account.id,
      };
      db.depotOrders.unshift(order);
      db.transactions.unshift({
        id: `tx-${crypto.randomUUID().slice(0, 8)}`,
        accountId: account.id,
        bookingDate: todayIso(),
        valutaDate: todayIso(),
        counterparty: "DKB Depot Order",
        purpose: `Verkauf ${quantity}x ${holding.shortName} (${holding.isin})`,
        amount: total,
        currency: "EUR",
        category: "investment",
        status: "booked",
        kind: "depot",
      });
      saveDb(db);
      sendJson(res, 201, { order, holding, account });
      return;
    }

    // Mailbox
    if (method === "GET" && pathname === "/api/messages") {
      const db = getDb();
      sendJson(res, 200, {
        messages: db.messages,
        unreadCount: db.messages.filter((m) => !m.read && !m.archived).length,
      });
      return;
    }

    const msgMatch = pathname.match(/^\/api\/messages\/([^/]+)$/);
    if (method === "PATCH" && msgMatch) {
      const body = await readJsonBody<{ read?: boolean; archived?: boolean }>(req);
      const db = getDb();
      const msg = db.messages.find((m) => m.id === msgMatch[1]);
      if (!msg) {
        sendJson(res, 404, { error: "Nachricht nicht gefunden." });
        return;
      }
      if (typeof body.read === "boolean") msg.read = body.read;
      if (typeof body.archived === "boolean") msg.archived = body.archived;
      saveDb(db);
      sendJson(res, 200, {
        message: msg,
        unreadCount: db.messages.filter((m) => !m.read && !m.archived).length,
      });
      return;
    }

    // Analytics
    if (method === "GET" && pathname === "/api/analytics") {
      sendJson(res, 200, buildAnalytics(user.id));
      return;
    }

    // Reset demo data
    if (method === "POST" && pathname === "/api/demo/reset") {
      const db = resetDb();
      const { token, cookie } = createSession(db.users[0].id);
      sendJson(
        res,
        200,
        { ok: true, token, message: "Demo-Daten wurden erfolgreich zurückgesetzt." },
        { "Set-Cookie": cookie }
      );
      return;
    }

    sendJson(res, 404, { error: `API-Endpunkt nicht gefunden: ${method} ${pathname}` });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unbekannter Serverfehler";
    sendJson(res, message === "Invalid JSON" ? 400 : 500, { error: message });
  }
}
