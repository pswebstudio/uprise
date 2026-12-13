import crypto from "node:crypto";
import { sha256 } from "@/lib/auth";

/**
 * Security helpers: app PIN hashing (scrypt, via auth.ts), TOTP 2FA
 * (RFC 4226/6238, no external dependency), AES-256-GCM encryption for the
 * TOTP secret at rest, and one-time backup codes.
 *
 * Set TWO_FACTOR_ENCRYPTION_KEY in production. Fallbacks exist only so a
 * missing env var never crashes login; they derive from existing secrets.
 */

function encryptionKey(): Buffer {
  const material =
    process.env.TWO_FACTOR_ENCRYPTION_KEY ||
    process.env.AUTH_SECRET ||
    process.env.DATABASE_URL ||
    "uprise-dev-insecure-secret-change-me";
  return crypto.createHash("sha256").update(material).digest();
}

export function encryptSecret(plain: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const enc = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1.${iv.toString("base64url")}.${tag.toString("base64url")}.${enc.toString("base64url")}`;
}

export function decryptSecret(payload: string): string | null {
  try {
    const [version, ivB64, tagB64, dataB64] = payload.split(".");
    if (version !== "v1" || !ivB64 || !tagB64 || !dataB64) return null;
    const decipher = crypto.createDecipheriv("aes-256-gcm", encryptionKey(), Buffer.from(ivB64, "base64url"));
    decipher.setAuthTag(Buffer.from(tagB64, "base64url"));
    return Buffer.concat([decipher.update(Buffer.from(dataB64, "base64url")), decipher.final()]).toString("utf8");
  } catch {
    return null;
  }
}

/* ───────── Base32 ───────── */

const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
export function base32Encode(buf: Buffer): string {
  let bits = 0, value = 0, out = "";
  for (const byte of buf) {
    value = (value << 8) | byte; bits += 8;
    while (bits >= 5) { out += B32[(value >>> (bits - 5)) & 31]; bits -= 5; }
  }
  if (bits > 0) out += B32[(value << (5 - bits)) & 31];
  return out;
}
export function base32Decode(str: string): Buffer {
  const cleaned = str.toUpperCase().replace(/[^A-Z2-7]/g, "");
  let bits = 0, value = 0; const bytes: number[] = [];
  for (const ch of cleaned) {
    const idx = B32.indexOf(ch);
    if (idx < 0) continue;
    value = (value << 5) | idx; bits += 5;
    if (bits >= 8) { bytes.push((value >>> (bits - 8)) & 0xff); bits -= 8; }
  }
  return Buffer.from(bytes);
}

/* ───────── TOTP ───────── */

export function generateTotpSecret(): string {
  return base32Encode(crypto.randomBytes(20));
}

function hotp(secretBase32: string, counter: number): string {
  const key = base32Decode(secretBase32);
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(counter));
  const digest = crypto.createHmac("sha1", key).update(msg).digest();
  const offset = digest[digest.length - 1] & 0x0f;
  const code = ((digest[offset] & 0x7f) << 24) | ((digest[offset + 1] & 0xff) << 16) | ((digest[offset + 2] & 0xff) << 8) | (digest[offset + 3] & 0xff);
  return String(code % 1_000_000).padStart(6, "0");
}

export function totpCode(secretBase32: string, timeMs = Date.now()): string {
  return hotp(secretBase32, Math.floor(timeMs / 30000));
}

export function verifyTotp(secretBase32: string, code: string, timeMs = Date.now()): boolean {
  const cleaned = code.replace(/\s/g, "");
  if (!/^\d{6}$/.test(cleaned)) return false;
  const step = Math.floor(timeMs / 30000);
  for (const delta of [-1, 0, 1]) {
    if (hotp(secretBase32, step + delta) === cleaned) return true;
  }
  return false;
}

export function totpUri(secretBase32: string, account: string): string {
  const label = encodeURIComponent(`UPRISE:${account}`);
  return `otpauth://totp/${label}?secret=${secretBase32}&issuer=UPRISE&digits=6&period=30`;
}

/* ───────── Backup codes ───────── */

export function generateBackupCodes(count = 8): string[] {
  const codes: string[] = [];
  for (let i = 0; i < count; i++) {
    const raw = crypto.randomBytes(5).toString("hex").toUpperCase();
    codes.push(`${raw.slice(0, 5)}-${raw.slice(5).padEnd(5, "0")}`);
  }
  return codes;
}

export const hashBackupCode = (code: string) => sha256(code.replace(/[\s-]/g, "").toUpperCase());

export function matchBackupCode(code: string, hashes: string[]): number {
  const idx = hashes.indexOf(hashBackupCode(code));
  return idx;
}
