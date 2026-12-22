import type { IncomingMessage, ServerResponse } from "node:http";
import crypto from "node:crypto";

const DEMO_USER = {
  id: "usr-demo-1",
  loginName: "demo.dkb",
  fullName: "Lena Bergmann",
  email: "lena.bergmann@example.de",
  phone: "+49 170 •••• 482",
  customerSince: "2021-04-12",
  tier: "Aktivstatus",
  preferences: { darkMode: false, privacyMode: false, pushTransactions: true, pushSecurity: true, pushOffers: false, language: "de" },
};

const DEMO_PIN = "123456";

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

    if (method === "GET" && path === "/api/health") {
      sendJson(res, 200, { status: "ok", demo: true });
      return;
    }

    if (method === "POST" && path === "/api/auth/login") {
      const body = await readBody(req);
      const loginName = String(body.loginName || "").trim().toLowerCase();
      const pin = String(body.pin || "");

      if (loginName === "demo.dkb" && pin === DEMO_PIN) {
        const token = crypto.randomBytes(16).toString("hex");
        const cookie = `dkb_demo_session=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=604800`;
        sendJson(res, 200, { status: "authenticated", token, user: DEMO_USER }, { "Set-Cookie": cookie });
        return;
      }

      sendJson(res, 401, { error: "Anmeldedaten ungültig. Demo: demo.dkb / 123456" });
      return;
    }

    if (method === "GET" && path === "/api/auth/me") {
      sendJson(res, 200, { user: DEMO_USER, unreadMessages: 1, demoMode: true });
      return;
    }

    if (method === "GET" && path === "/api/accounts") {
      sendJson(res, 200, {
        accounts: [
          { id: "acc-giro", name: "Girokonto", balance: 6842.37, availableBalance: 8842.37, iban: "DE89 1203 0000 1048 2917 01", type: "checking" },
          { id: "acc-tagesgeld", name: "Tagesgeld", balance: 18450, availableBalance: 18450, iban: "DE44 1203 0000 1092 8411 02", type: "savings" },
        ],
        totalLiquidity: 25292.37,
      });
      return;
    }

    if (method === "POST" && path === "/api/auth/logout") {
      sendJson(res, 200, { ok: true }, { "Set-Cookie": "dkb_demo_session=; Path=/; Max-Age=0" });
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
