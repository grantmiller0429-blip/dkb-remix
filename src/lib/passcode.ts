const STORAGE_PREFIX = "dkb_tx_passcode_v1:";
const LOCKOUT_PREFIX = "dkb_tx_passcode_lock_v1:";
const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_DURATION_MS = 30_000;

export const PASSCODE_MIN_LENGTH = 4;
export const PASSCODE_MAX_LENGTH = 6;

interface StoredPasscodeRecord {
  version: 1;
  hash: string;
  updatedAt: string;
}

interface LockoutRecord {
  failures: number;
  lockedUntil: number;
}

export function isValidPasscodeFormat(raw: string): boolean {
  const clean = raw.trim();
  return /^\d{4,6}$/.test(clean);
}

/**
 * Pure-JS SHA-256 fallback for environments where Web Crypto SubtleCrypto is
 * unavailable (e.g. non-secure HTTP LAN origins).
 */
function sha256Fallback(message: string): string {
  const utf8 = unescape(encodeURIComponent(message));
  const words: number[] = [];
  for (let i = 0; i < utf8.length; i++) {
    words[i >> 2] |= utf8.charCodeAt(i) << (24 - (i % 4) * 8);
  }
  const bitLen = utf8.length * 8;
  words[bitLen >> 5] |= 0x80 << (24 - (bitLen % 32));
  words[(((bitLen + 64) >> 9) << 4) + 15] = bitLen;

  const k = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ];
  const h = [
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
    0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ];

  const rrot = (v: number, n: number) => (v >>> n) | (v << (32 - n));
  const w = new Array<number>(64);

  for (let i = 0; i < words.length; i += 16) {
    for (let j = 0; j < 16; j++) w[j] = words[i + j] | 0;
    for (let j = 16; j < 64; j++) {
      const s0 = rrot(w[j - 15], 7) ^ rrot(w[j - 15], 18) ^ (w[j - 15] >>> 3);
      const s1 = rrot(w[j - 2], 17) ^ rrot(w[j - 2], 19) ^ (w[j - 2] >>> 10);
      w[j] = (w[j - 16] + s0 + w[j - 7] + s1) | 0;
    }

    let [a, b, c, d, e, f, g, hh] = h;
    for (let j = 0; j < 64; j++) {
      const s1 = rrot(e, 6) ^ rrot(e, 11) ^ rrot(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (hh + s1 + ch + k[j] + w[j]) | 0;
      const s0 = rrot(a, 2) ^ rrot(a, 13) ^ rrot(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (s0 + maj) | 0;

      hh = g;
      g = f;
      f = e;
      e = (d + temp1) | 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) | 0;
    }

    h[0] = (h[0] + a) | 0;
    h[1] = (h[1] + b) | 0;
    h[2] = (h[2] + c) | 0;
    h[3] = (h[3] + d) | 0;
    h[4] = (h[4] + e) | 0;
    h[5] = (h[5] + f) | 0;
    h[6] = (h[6] + g) | 0;
    h[7] = (h[7] + hh) | 0;
  }

  return h.map((v) => (v >>> 0).toString(16).padStart(8, "0")).join("");
}

async function hashPasscode(uid: string, passcode: string): Promise<string> {
  const payload = `dkb-tx-passcode-v1:${uid}:${passcode.trim()}`;
  if (typeof crypto !== "undefined" && crypto.subtle && typeof TextEncoder !== "undefined") {
    const data = new TextEncoder().encode(payload);
    const digest = await crypto.subtle.digest("SHA-256", data);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  }
  return sha256Fallback(payload);
}

function readRecord(uid: string): StoredPasscodeRecord | null {
  try {
    const raw = localStorage.getItem(`${STORAGE_PREFIX}${uid}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredPasscodeRecord>;
    if (parsed.version === 1 && typeof parsed.hash === "string" && parsed.hash.length === 64) {
      return parsed as StoredPasscodeRecord;
    }
    return null;
  } catch {
    return null;
  }
}

function readLockout(uid: string): LockoutRecord {
  try {
    const raw = localStorage.getItem(`${LOCKOUT_PREFIX}${uid}`);
    if (!raw) return { failures: 0, lockedUntil: 0 };
    const parsed = JSON.parse(raw) as Partial<LockoutRecord>;
    return {
      failures: typeof parsed.failures === "number" ? parsed.failures : 0,
      lockedUntil: typeof parsed.lockedUntil === "number" ? parsed.lockedUntil : 0,
    };
  } catch {
    return { failures: 0, lockedUntil: 0 };
  }
}

function writeLockout(uid: string, record: LockoutRecord): void {
  try {
    if (record.failures === 0 && record.lockedUntil === 0) {
      localStorage.removeItem(`${LOCKOUT_PREFIX}${uid}`);
    } else {
      localStorage.setItem(`${LOCKOUT_PREFIX}${uid}`, JSON.stringify(record));
    }
  } catch {
    // ignore storage quota errors
  }
}

export function hasTransactionPasscode(uid: string): boolean {
  return Boolean(uid && readRecord(uid));
}

export function getTransactionPasscodeUpdatedAt(uid: string): string | null {
  return readRecord(uid)?.updatedAt ?? null;
}

export function getPasscodeLockoutRemainingSeconds(uid: string): number {
  const lock = readLockout(uid);
  if (lock.lockedUntil <= Date.now()) return 0;
  return Math.ceil((lock.lockedUntil - Date.now()) / 1000);
}

export async function setTransactionPasscode(uid: string, passcode: string): Promise<void> {
  if (!uid) {
    throw new Error("Kein aktiver Benutzer angemeldet.");
  }
  const clean = passcode.trim();
  if (!isValidPasscodeFormat(clean)) {
    throw new Error(
      `Der Transaktions-Passcode muss aus ${PASSCODE_MIN_LENGTH} bis ${PASSCODE_MAX_LENGTH} Ziffern bestehen.`
    );
  }
  const hash = await hashPasscode(uid, clean);
  const record: StoredPasscodeRecord = {
    version: 1,
    hash,
    updatedAt: new Date().toISOString(),
  };
  localStorage.setItem(`${STORAGE_PREFIX}${uid}`, JSON.stringify(record));
  writeLockout(uid, { failures: 0, lockedUntil: 0 });
}

export async function verifyTransactionPasscode(
  uid: string,
  passcode: string
): Promise<{ ok: boolean; error?: string; lockedUntil?: number }> {
  if (!uid) {
    return { ok: false, error: "Nicht angemeldet." };
  }
  const record = readRecord(uid);
  if (!record) {
    return {
      ok: false,
      error: "Es wurde noch kein Transaktions-Passcode eingerichtet.",
    };
  }

  const lock = readLockout(uid);
  if (lock.lockedUntil > Date.now()) {
    const secs = Math.ceil((lock.lockedUntil - Date.now()) / 1000);
    return {
      ok: false,
      lockedUntil: lock.lockedUntil,
      error: `Zu viele Fehlversuche. Bitte warte ${secs} Sekunden.`,
    };
  }

  const clean = passcode.trim();
  if (!isValidPasscodeFormat(clean)) {
    return {
      ok: false,
      error: `Bitte einen ${PASSCODE_MIN_LENGTH}- bis ${PASSCODE_MAX_LENGTH}-stelligen Passcode eingeben.`,
    };
  }

  const candidateHash = await hashPasscode(uid, clean);
  if (candidateHash !== record.hash) {
    const nextFailures = lock.failures + 1;
    if (nextFailures >= MAX_FAILED_ATTEMPTS) {
      const lockedUntil = Date.now() + LOCKOUT_DURATION_MS;
      writeLockout(uid, { failures: 0, lockedUntil });
      return {
        ok: false,
        lockedUntil,
        error: "Zu viele Fehlversuche. Eingabe für 30 Sekunden gesperrt.",
      };
    }
    writeLockout(uid, { failures: nextFailures, lockedUntil: 0 });
    const remaining = MAX_FAILED_ATTEMPTS - nextFailures;
    return {
      ok: false,
      error: `Falscher Transaktions-Passcode. Noch ${remaining} ${
        remaining === 1 ? "Versuch" : "Versuche"
      }.`,
    };
  }

  writeLockout(uid, { failures: 0, lockedUntil: 0 });
  return { ok: true };
}

export async function changeTransactionPasscode(
  uid: string,
  currentPasscode: string,
  nextPasscode: string
): Promise<void> {
  const check = await verifyTransactionPasscode(uid, currentPasscode);
  if (!check.ok) {
    throw new Error(check.error ?? "Aktueller Transaktions-Passcode ist ungültig.");
  }
  await setTransactionPasscode(uid, nextPasscode);
}

export function resetTransactionPasscode(uid: string): void {
  try {
    localStorage.removeItem(`${STORAGE_PREFIX}${uid}`);
    writeLockout(uid, { failures: 0, lockedUntil: 0 });
  } catch {
    // ignore storage errors
  }
}
