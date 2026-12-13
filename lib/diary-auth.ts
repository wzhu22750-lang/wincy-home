import crypto from "node:crypto";
import { cookies } from "next/headers";

export const DIARY_UNLOCK_COOKIE_NAME = "wincy_diary_unlock";
const UNLOCK_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 天

function getDiaryPassword(): string {
  return process.env.DIARY_PASSWORD || "";
}

function getSigningSecret(): string {
  return (
    process.env.DIARY_SESSION_SECRET ||
    `${getDiaryPassword()}::${process.env.SUPABASE_SERVICE_ROLE_KEY || "wincy-diary-secret"}`
  );
}

export function isDiaryPasswordConfigured(): boolean {
  return getDiaryPassword().length > 0;
}

export function verifyDiaryPassword(input: string): boolean {
  const expected = getDiaryPassword();
  if (!expected || !input) return false;
  const a = Buffer.from(input, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function createDiaryUnlockToken(): string {
  const exp = String(Date.now() + UNLOCK_TTL_MS);
  const sig = crypto
    .createHmac("sha256", getSigningSecret())
    .update(exp)
    .digest("hex");
  return `${exp}.${sig}`;
}

export function verifyDiaryUnlockToken(token?: string | null): boolean {
  if (!token || !isDiaryPasswordConfigured()) return false;
  const parts = token.split(".");
  if (parts.length !== 2) return false;
  const [exp, sig] = parts;
  const expNum = Number(exp);
  if (!Number.isFinite(expNum) || expNum < Date.now()) return false;

  const expectedSig = crypto
    .createHmac("sha256", getSigningSecret())
    .update(exp)
    .digest("hex");

  const a = Buffer.from(sig, "utf8");
  const b = Buffer.from(expectedSig, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export async function isDiaryUnlocked(): Promise<boolean> {
  const cookieStore = await cookies();
  const token = cookieStore.get(DIARY_UNLOCK_COOKIE_NAME)?.value;
  return verifyDiaryUnlockToken(token);
}
