import { NextRequest, NextResponse } from "next/server";
import { getAdminSupabase } from "@/lib/admin-auth";
import {
  RECEIPTS_COOKIE_MAX_AGE,
  RECEIPTS_COOKIE_NAME,
  createReceiptToken,
  parseCookieReceiptTokens,
  serializeCookieReceiptTokens,
  verifyReceiptToken,
} from "@/lib/receipt";
import { parseReplyContent } from "@/lib/reply-format";
import { formatDateLabel } from "@/lib/supabase";
import type { VisitorReceiptItem } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_QUERY_TOKENS = 50;

function setReceiptsCookie(res: NextResponse, tokens: string[]): void {
  const serialized = serializeCookieReceiptTokens(tokens);
  res.cookies.set(RECEIPTS_COOKIE_NAME, serialized, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: serialized ? RECEIPTS_COOKIE_MAX_AGE : 0,
  });
}

export async function POST(req: NextRequest) {
  let body: { tokens?: unknown; removeToken?: unknown } = {};
  try {
    const parsed = (await req.json()) as { tokens?: unknown; removeToken?: unknown };
    if (parsed && typeof parsed === "object") {
      body = parsed;
    }
  } catch {
    return NextResponse.json({ error: "请求格式有误。" }, { status: 400 });
  }

  const rawClientTokens = Array.isArray(body.tokens) ? body.tokens : [];
  const rawCookieTokens = parseCookieReceiptTokens(
    req.cookies.get(RECEIPTS_COOKIE_NAME)?.value,
  );
  const removedId =
    typeof body.removeToken === "string"
      ? (verifyReceiptToken(body.removeToken)?.id ?? null)
      : null;

  const validIds: string[] = [];
  const validTokens: string[] = [];
  const seenIds = new Set<string>();
  let checkedCount = 0;

  for (const entry of [...rawClientTokens, ...rawCookieTokens]) {
    if (typeof entry !== "string") continue;
    checkedCount += 1;
    if (checkedCount > MAX_QUERY_TOKENS) break;

    const verified = verifyReceiptToken(entry);
    if (!verified) continue;
    if (removedId && verified.id === removedId) continue;
    if (seenIds.has(verified.id)) continue;

    seenIds.add(verified.id);
    validIds.push(verified.id);
    validTokens.push(verified.token);
  }

  if (validIds.length === 0) {
    const res = NextResponse.json(
      { ok: true, items: [] },
      { headers: { "Cache-Control": "no-store" } },
    );
    if (rawCookieTokens.length > 0 || removedId) {
      setReceiptsCookie(res, []);
    }
    return res;
  }

  const supabase = getAdminSupabase();
  if (!supabase) {
    const res = NextResponse.json(
      { ok: true, items: [], supabaseConfigured: false },
      { headers: { "Cache-Control": "no-store" } },
    );
    if (removedId || rawClientTokens.length > 0) {
      setReceiptsCookie(res, validTokens);
    }
    return res;
  }

  const { data, error } = await supabase
    .from("messages")
    .select("id, content, source, answer, is_public, answered_at, created_at")
    .in("id", validIds)
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json(
      { error: error.message },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }

  const items: VisitorReceiptItem[] = (data || []).map((row) => {
    const rawAnswer = typeof row.answer === "string" ? row.answer : null;
    const answer = parseReplyContent(rawAnswer).hasContent ? rawAnswer : null;
    const answeredAt = answer ? ((row.answered_at as string | null) ?? null) : null;
    const createdAt = row.created_at as string;

    return {
      receiptToken: createReceiptToken(row.id as string),
      content: row.content as string,
      source: row.source === "home" ? "home" : "ask",
      answer,
      isPublic: Boolean(row.is_public) && Boolean(answer),
      answeredAt,
      createdAt,
      dateLabel: formatDateLabel(createdAt),
      answeredDateLabel: answeredAt ? formatDateLabel(answeredAt) : null,
    };
  });

  const res = NextResponse.json(
    { ok: true, items },
    { headers: { "Cache-Control": "no-store" } },
  );
  setReceiptsCookie(
    res,
    items.map((item) => item.receiptToken),
  );
  return res;
}
