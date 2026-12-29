import type { IncomingMessage, ServerResponse } from "node:http";
import crypto from "node:crypto";

const BANKING_USER = {
  id: "usr-bank-1",
  loginName: "kunde.dkb",
  fullName: "Lena Bergmann",
  email: "lena.bergmann@example.de",
  phone: "+49 170 •••• 482",
  customerSince: "2021-04-12",
  tier: "Aktivstatus",
  preferences: { darkMode: false, privacyMode: false, pushTransactions: true, pushSecurity: true, pushOffers: false, language: "de" },
};

const ACCOUNT_PIN = "123456";

const ACCOUNTS = [
  {
    id: "acc-giro",
    userId: "usr-bank-1",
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
    userId: "usr-bank-1",
    name: "Tagesgeld",
    productName: "DKB Tagesgeld",
    type: "savings",
    iban: "DE44 1203 0000 1092 8411 02",
    bic: "BYLADEM1001",
    balance: 18450,
    availableBalance: 18450,
    currency: "EUR",
    interestRate: 1.75,
    status: "active",
    color: "teal",
  },
  {
    id: "acc-fiat",
    userId: "usr-bank-1",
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
];

const TRANSACTIONS = [
  {
    id: "tx-1",
    accountId: "acc-giro",
    bookingDate: "2026-12-20",
    valutaDate: "2026-12-20",
    counterparty: "Gehalt – Muster GmbH",
    purpose: "Gehalt Dezember 2026",
    amount: 4120.5,
    currency: "EUR",
    category: "gehalt",
    status: "booked",
    kind: "salary",
  },
  {
    id: "tx-2",
    accountId: "acc-giro",
    bookingDate: "2026-12-18",
    valutaDate: "2026-12-18",
    counterparty: "REWE Markt",
    purpose: "Lebensmittel",
    amount: -84.32,
    currency: "EUR",
    category: "lebensmittel",
    status: "booked",
    kind: "card",
  },
  {
    id: "tx-3",
    accountId: "acc-giro",
    bookingDate: "2026-12-15",
    valutaDate: "2026-12-15",
    counterparty: "Wohnung Miete",
    purpose: "Miete Dezember",
    amount: -1280,
    currency: "EUR",
    category: "wohnen",
    status: "booked",
    kind: "sepa",
  },
  {
    id: "tx-4",
    accountId: "acc-tagesgeld",
    bookingDate: "2026-12-01",
    valutaDate: "2026-12-01",
    counterparty: "DKB Zinsen",
    purpose: "Tagesgeld Zinsen",
    amount: 26.9,
    currency: "EUR",
    category: "zinsen",
    status: "booked",
    kind: "interest",
  },
  {
    id: "tx-5",
    accountId: "acc-giro",
    bookingDate: "2026-12-12",
    valutaDate: "2026-12-12",
    counterparty: "Spotify",
    purpose: "Abo",
    amount: -10.99,
    currency: "EUR",
    category: "abos",
    status: "booked",
    kind: "card",
  },
];

const CARDS = [
  {
    id: "card-1",
    accountId: "acc-giro",
    holderName: "LENA BERGMANN",
    type: "Visa Debit",
    label: "Hauptkarte",
    maskedNumber: "**** **** **** 4821",
    last4: "4821",
    expiry: "12/28",
    cvv: "***",
    status: "active",
    onlinePayments: true,
    foreignPayments: true,
    contactless: true,
    applePay: true,
    googlePay: false,
    dailyLimit: 2000,
    monthlyLimit: 5000,
    monthlySpent: 842.15,
    pinLastChanged: "2025-03-10",
  },
];

const MESSAGES = [
  {
    id: "msg-1",
    category: "Kontoauszug",
    title: "Kontoauszug November 2026",
    preview: "Ihr Kontoauszug steht bereit.",
    body: "Der Kontoauszug für November 2026 wurde erstellt.",
    date: "2026-12-01",
    read: false,
    archived: false,
    hasAttachment: true,
    attachmentName: "Kontoauszug_Nov_2026.pdf",
  },
];

function sendJson(res: ServerResponse, status: number, data: unknown, headers?: Record<string, string>) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    ...headers,
  });
  res.end(JSON.stringify(data));
}

async function readBody(req: IncomingMessage): Promise<any> {
  return new Promise((resolve) => {
    const chunks: Buffer[] = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString() || "{}"));
      } catch {
        resolve({});
      }
    });
    req.on("error", () => resolve({}));
  });
}

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  try {
    const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
    const path = url.pathname;
    const method = (req.method || "GET").toUpperCase();

    // Health
    if (method === "GET" && path === "/api/health") {
      sendJson(res, 200, { status: "ok" });
      return;
    }

    // Auth
    if (method === "POST" && path === "/api/auth/login") {
      const body = await readBody(req);
      const loginName = String(body.loginName || "").trim().toLowerCase();
      const pin = String(body.pin || "");
      if (loginName === "kunde.dkb" && pin === ACCOUNT_PIN) {
        const token = crypto.randomBytes(16).toString("hex");
        sendJson(
          res,
          200,
          { status: "authenticated", token, user: BANKING_USER },
          { "Set-Cookie": `dkb_session=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=604800` }
        );
        return;
      }
      sendJson(res, 401, { error: "Anmeldedaten ungültig. Zugang: kunde.dkb / 123456" });
      return;
    }

    if (method === "GET" && path === "/api/auth/me") {
      sendJson(res, 200, { user: BANKING_USER, unreadMessages: 1 });
      return;
    }

    if (method === "POST" && path === "/api/auth/logout") {
      sendJson(res, 200, { ok: true }, { "Set-Cookie": "dkb_session=; Path=/; Max-Age=0" });
      return;
    }

    // Accounts
    if (method === "GET" && path === "/api/accounts") {
      sendJson(res, 200, {
        accounts: ACCOUNTS,
        totalLiquidity: 33713.12,
        totalAssets: 47341.25,
        depotValue: 13628.13,
        depotGain: 842.3,
        depotGainPct: 6.6,
      });
      return;
    }

    // Transactions
    if (method === "GET" && path === "/api/transactions") {
      let list = [...TRANSACTIONS];
      const accountId = url.searchParams.get("accountId");
      const category = url.searchParams.get("category");
      const direction = url.searchParams.get("direction");
      const q = url.searchParams.get("q")?.toLowerCase();

      if (accountId && accountId !== "all") list = list.filter((t) => t.accountId === accountId);
      if (category && category !== "all") list = list.filter((t) => t.category === category);
      if (direction === "in") list = list.filter((t) => t.amount > 0);
      if (direction === "out") list = list.filter((t) => t.amount < 0);
      if (q) {
        list = list.filter(
          (t) =>
            t.counterparty.toLowerCase().includes(q) ||
            t.purpose.toLowerCase().includes(q)
        );
      }

      sendJson(res, 200, { transactions: list, total: list.length });
      return;
    }

    // Cards
    if (method === "GET" && path === "/api/cards") {
      sendJson(res, 200, { cards: CARDS });
      return;
    }

    const cardPath = path.match(/^\/api\/cards\/([^/]+)$/);
    if (method === "PATCH" && cardPath) {
      const cardId = decodeURIComponent(cardPath[1]);
      const card = CARDS.find((item) => item.id === cardId);
      if (!card) {
        sendJson(res, 404, { error: "Karte nicht gefunden." });
        return;
      }

      const body = await readBody(req);
      const updates: Record<string, unknown> = {};
      if (body.status !== undefined) {
        if (body.status !== "active" && body.status !== "frozen") {
          sendJson(res, 400, { error: "Ungültiger Kartenstatus." });
          return;
        }
        updates.status = body.status;
      }
      for (const field of ["onlinePayments", "foreignPayments", "contactless", "applePay", "googlePay"]) {
        if (body[field] !== undefined) {
          if (typeof body[field] !== "boolean") {
            sendJson(res, 400, { error: "Ungültige Karteneinstellung." });
            return;
          }
          updates[field] = body[field];
        }
      }
      for (const [field, max] of [["dailyLimit", 10000], ["monthlyLimit", 50000]] as const) {
        if (body[field] !== undefined) {
          if (typeof body[field] !== "number" || !Number.isFinite(body[field]) || body[field] < 250 || body[field] > max) {
            sendJson(res, 400, { error: "Ungültiges Kartenlimit." });
            return;
          }
          updates[field] = body[field];
        }
      }
      if (body.resetPin !== undefined && typeof body.resetPin !== "boolean") {
        sendJson(res, 400, { error: "Ungültige PIN-Aktualisierung." });
        return;
      }
      if (body.resetPin) updates.pinLastChanged = new Date().toISOString().slice(0, 10);

      Object.assign(card, updates);
      sendJson(res, 200, { card });
      return;
    }

    // Messages
    if (method === "GET" && path === "/api/messages") {
      sendJson(res, 200, { messages: MESSAGES, unreadCount: 1 });
      return;
    }

    // Recipients
    if (method === "GET" && path === "/api/recipients") {
      sendJson(res, 200, {
        recipients: [
          { id: "rec-1", name: "Max Mustermann", iban: "DE12 3456 7890 1234 5678 90", bic: "COBADEFFXXX" },
          { id: "rec-2", name: "Anna Beispiel", iban: "DE98 7654 3210 9876 5432 10", bic: "BYLADEM1001" },
        ],
      });
      return;
    }

    // Standing orders
    if (method === "GET" && path === "/api/standing-orders") {
      sendJson(res, 200, {
        standingOrders: [
          {
            id: "so-1",
            accountId: "acc-giro",
            recipient: "Wohnung Miete",
            iban: "DE11 2222 3333 4444 5555 66",
            amount: 1280,
            purpose: "Miete",
            interval: "monthly",
            executionDay: 1,
            nextExecution: "2027-01-01",
            status: "active",
          },
        ],
      });
      return;
    }

    // Depot
    if (method === "GET" && path === "/api/depot") {
      sendJson(res, 200, {
        holdings: [
          {
            id: "h1",
            isin: "IE00B4L5Y983",
            wkn: "A0RPWH",
            name: "iShares Core MSCI World",
            shortName: "MSCI World",
            assetClass: "ETF",
            quantity: 42,
            avgBuyPrice: 78.2,
            currentPrice: 89.45,
            dayChangePct: 0.4,
          },
        ],
        orders: [],
        totalValue: 3756.9,
        totalCost: 3284.4,
        totalGain: 472.5,
        totalGainPct: 14.4,
        performance: [
          { date: "2026-11-01", value: 3400 },
          { date: "2026-12-01", value: 3650 },
          { date: "2026-12-22", value: 3756.9 },
        ],
      });
      return;
    }

    // Analytics
    if (method === "GET" && path === "/api/analytics") {
      sendJson(res, 200, {
        totalIncome: 4147.4,
        totalExpenses: 1375.31,
        netSavings: 2772.09,
        savingsRate: 66.8,
        monthly: [
          { month: "2026-10", income: 3980, expenses: 1520 },
          { month: "2026-11", income: 4050, expenses: 1410 },
          { month: "2026-12", income: 4147.4, expenses: 1375.31 },
        ],
        categories: [
          { category: "wohnen", amount: 1280, percentage: 93.1, count: 1 },
          { category: "lebensmittel", amount: 84.32, percentage: 6.1, count: 1 },
          { category: "abos", amount: 10.99, percentage: 0.8, count: 1 },
        ],
      });
      return;
    }

    // Profile update (no-op success)
    if (method === "PATCH" && path === "/api/profile") {
      sendJson(res, 200, { user: BANKING_USER });
      return;
    }

    // Reset data
    if (method === "POST" && path === "/api/reset") {
      const token = crypto.randomBytes(16).toString("hex");
      sendJson(res, 200, { ok: true, token, message: "Daten zurückgesetzt." });
      return;
    }

    // Safe fallback for any other route the UI might call
    if (path.startsWith("/api/")) {
      sendJson(res, 200, { ok: true });
      return;
    }

    sendJson(res, 404, { error: "Not found" });
  } catch (err) {
    console.error(err);
    if (!res.headersSent) {
      sendJson(res, 500, { error: "Interner Fehler" });
    }
  }
}
