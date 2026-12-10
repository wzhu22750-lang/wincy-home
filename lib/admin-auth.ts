import crypto from "node:crypto";
import { cookies } from "next/headers";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export const ADMIN_COOKIE_NAME = "wincy_admin_session";
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 天

function getAdminPassword(): string {
  return process.env.ADMIN_PASSWORD || "";
}

function getSigningSecret(): string {
  return (
    process.env.ADMIN_SESSION_SECRET ||
    `${getAdminPassword()}::${process.env.SUPABASE_SERVICE_ROLE_KEY || "wincy-local-secret"}`
  );
}

export function isAdminPasswordConfigured(): boolean {
  return getAdminPassword().length > 0;
}

export function verifyAdminPassword(input: string): boolean {
  const expected = getAdminPassword();
  if (!expected || !input) return false;
  const a = Buffer.from(input, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function createAdminSessionToken(): string {
  const exp = String(Date.now() + SESSION_TTL_MS);
  const sig = crypto
    .createHmac("sha256", getSigningSecret())
    .update(exp)
    .digest("hex");
  return `${exp}.${sig}`;
}

export function verifyAdminSessionToken(token?: string | null): boolean {
  if (!token || !isAdminPasswordConfigured()) return false;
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

export async function isAdminAuthenticated(): Promise<boolean> {
  const cookieStore = await cookies();
  const token = cookieStore.get(ADMIN_COOKIE_NAME)?.value;
  return verifyAdminSessionToken(token);
}

let adminClient: SupabaseClient | null = null;

export function getAdminSupabase(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
  if (!url || !serviceKey) return null;
  if (!adminClient) {
    adminClient = createClient(url, serviceKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    });
  }
  return adminClient;
}
