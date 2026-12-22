import crypto from "node:crypto";
import type { IncomingMessage } from "node:http";
import { getDb, saveDb, type StoredUser } from "./db.ts";

export const SESSION_COOKIE_NAME = "dkb_demo_session";
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days

function hashToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export function createSession(userId: string): { token: string; cookie: string } {
  const db = getDb();
  const token = crypto.randomBytes(32).toString("hex");
  const now = Date.now();

  // Prune expired sessions
  db.sessions = db.sessions.filter((s) => s.expiresAt > now);
  db.sessions.push({
    tokenHash: hashToken(token),
    userId,
    createdAt: now,
    expiresAt: now + SESSION_TTL_MS,
  });
  saveDb(db);

  const maxAge = Math.floor(SESSION_TTL_MS / 1000);
  const cookie = `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}`;
  return { token, cookie };
}

export function clearSessionCookie(): string {
  return `${SESSION_COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;
}

export function extractToken(req: IncomingMessage): string | null {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.toLowerCase().startsWith("bearer ")) {
    const bearer = authHeader.slice(7).trim();
    if (bearer) return bearer;
  }

  const cookieHeader = req.headers.cookie;
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    if (key === SESSION_COOKIE_NAME) {
      return decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return null;
}

export function getAuthenticatedUser(req: IncomingMessage): StoredUser | null {
  const token = extractToken(req);
  if (!token) return null;

  const db = getDb();
  const now = Date.now();
  const tokenHash = hashToken(token);
  const session = db.sessions.find((s) => s.tokenHash === tokenHash && s.expiresAt > now);
  if (!session) return null;

  return db.users.find((u) => u.id === session.userId) ?? null;
}

export function destroySession(req: IncomingMessage): void {
  const token = extractToken(req);
  if (!token) return;
  const db = getDb();
  const tokenHash = hashToken(token);
  db.sessions = db.sessions.filter((s) => s.tokenHash !== tokenHash);
  saveDb(db);
}

export function isValidIban(raw: string): boolean {
  const iban = raw.replace(/\s+/g, "").toUpperCase();
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(iban)) return false;

  // Rearrange first 4 chars to end and compute mod-97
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
