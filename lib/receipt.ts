import crypto from "node:crypto";
import type { NextResponse } from "next/server";

const ALPHABET = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
const BASE = 62n;
const RECEIPT_TOKEN_LENGTH = 37;
const MAX_216_BIT = 1n << 216n;
const MAC_BYTES = 11;

export const RECEIPTS_COOKIE_NAME = "wincy_receipts";
export const RECEIPTS_PRESENCE_COOKIE_NAME = "wincy_has_receipts";
export const RECEIPTS_COOKIE_MAX_AGE = 400 * 24 * 60 * 60;
export const MAX_COOKIE_RECEIPTS = 25;

function getReceiptSecret(): string {
  return (
    process.env.RECEIPT_SECRET ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.ADMIN_SESSION_SECRET ||
    "wincy-local-receipt-secret"
  );
}

function uuidToBytes(uuid: string): Buffer | null {
  const hex = uuid.replace(/-/g, "").trim();
  if (!/^[0-9a-fA-F]{32}$/.test(hex)) return null;
  return Buffer.from(hex, "hex");
}

function bytesToUuid(buf: Buffer): string {
  const hex = buf.toString("hex").toLowerCase();
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

function encodeBase62_27(buf: Buffer): string {
  let n = BigInt("0x" + buf.toString("hex"));
  let out = "";
  for (let i = 0; i < RECEIPT_TOKEN_LENGTH; i++) {
    out = ALPHABET[Number(n % BASE)] + out;
    n /= BASE;
  }
  return out;
}

function decodeBase62_27(token: string): Buffer | null {
  if (typeof token !== "string" || token.length !== RECEIPT_TOKEN_LENGTH) return null;
  let n = 0n;
  for (let i = 0; i < RECEIPT_TOKEN_LENGTH; i++) {
    const idx = ALPHABET.indexOf(token[i]);
    if (idx < 0) return null;
    n = n * BASE + BigInt(idx);
  }
  if (n >= MAX_216_BIT) return null;
  const hex = n.toString(16).padStart(54, "0");
  return Buffer.from(hex, "hex");
}

function computeMac11(uuidBuf: Buffer): Buffer {
  return crypto
    .createHmac("sha256", getReceiptSecret())
    .update("wincy-receipt-v1:")
    .update(uuidBuf)
    .digest()
    .subarray(0, MAC_BYTES);
}

export function createReceiptToken(messageId: string): string {
  const uuidBuf = uuidToBytes(messageId);
  if (!uuidBuf) {
    throw new Error(`Invalid message UUID: ${messageId}`);
  }
  const mac = computeMac11(uuidBuf);
  return encodeBase62_27(Buffer.concat([uuidBuf, mac]));
}

export function extractReceiptCandidate(input: string): string | null {
  const trimmed = input.trim();
  if (/^[0-9A-Za-z]{37}$/.test(trimmed)) {
    return trimmed;
  }
  const match = trimmed.match(/[?&](?:r|receipt)=([0-9A-Za-z]{37})(?:[&#]|$)/);
  return match ? match[1] : null;
}

export function verifyReceiptToken(input: string): { id: string; token: string } | null {
  const candidate = extractReceiptCandidate(input);
  if (!candidate) return null;

  const decoded = decodeBase62_27(candidate);
  if (!decoded || decoded.length !== 27) return null;

  const uuidBuf = decoded.subarray(0, 16);
  const actualMac = decoded.subarray(16, 27);
  const expectedMac = computeMac11(uuidBuf);

  if (!crypto.timingSafeEqual(actualMac, expectedMac)) {
    return null;
  }

  return {
    id: bytesToUuid(uuidBuf),
    token: candidate,
  };
}

export function parseCookieReceiptTokens(cookieValue?: string | null): string[] {
  if (!cookieValue) return [];
  const seen = new Set<string>();
  const valid: string[] = [];

  for (const part of cookieValue.split(",")) {
    const verified = verifyReceiptToken(part);
    if (!verified || seen.has(verified.token)) continue;
    seen.add(verified.token);
    valid.push(verified.token);
    if (valid.length >= MAX_COOKIE_RECEIPTS) break;
  }
  return valid;
}

export function serializeCookieReceiptTokens(tokens: string[]): string {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const t of tokens) {
    if (!t || seen.has(t)) continue;
    seen.add(t);
    out.push(t);
    if (out.length >= MAX_COOKIE_RECEIPTS) break;
  }
  return out.join(",");
}

export function applyReceiptsCookies(res: NextResponse, tokens: string[]): void {
  const serialized = serializeCookieReceiptTokens(tokens);
  const secure = process.env.NODE_ENV === "production";
  const maxAge = serialized ? RECEIPTS_COOKIE_MAX_AGE : 0;

  res.cookies.set(RECEIPTS_COOKIE_NAME, serialized, {
    httpOnly: true,
    sameSite: "lax",
    secure,
    path: "/",
    maxAge,
  });
  res.cookies.set(RECEIPTS_PRESENCE_COOKIE_NAME, serialized ? "1" : "", {
    httpOnly: false,
    sameSite: "lax",
    secure,
    path: "/",
    maxAge,
  });
}
