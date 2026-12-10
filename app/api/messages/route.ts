import { NextRequest, NextResponse } from "next/server";
import { getAdminSupabase } from "@/lib/admin-auth";
import {
  RECEIPTS_COOKIE_MAX_AGE,
  RECEIPTS_COOKIE_NAME,
  createReceiptToken,
  parseCookieReceiptTokens,
  serializeCookieReceiptTokens,
} from "@/lib/receipt";
import { formatDateLabel } from "@/lib/supabase";
import type { VisitorReceiptItem } from "@/lib/types";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  let body: { content?: unknown; source?: unknown };
  try {
    body = (await req.json()) as { content?: unknown; source?: unknown };
  } catch {
    return NextResponse.json({ error: "请求格式有误。" }, { status: 400 });
  }

  const source: "home" | "ask" = body.source === "home" ? "home" : "ask";
  const maxLen = source === "home" ? 240 : 500;
  const text = typeof body.content === "string" ? body.content.trim() : "";

  if (!text) {
    return NextResponse.json({ error: "先写下一点字吧。" }, { status: 400 });
  }
  if (text.length > maxLen) {
    return NextResponse.json(
      { error: `字数超出上限（最多 ${maxLen} 字）。` },
      { status: 400 },
    );
  }

  const supabase = getAdminSupabase();
  if (!supabase) {
    return NextResponse.json(
      { error: "尚未配置数据库", fallbackLocal: true },
      { status: 503 },
    );
  }

  const { data, error } = await supabase
    .from("messages")
    .insert({
      content: text,
      source,
      is_public: false,
      answer: null,
    })
    .select("id, content, source, created_at")
    .single();

  if (error || !data) {
    return NextResponse.json(
      { error: error?.message || "寄出失败，请稍后再试。" },
      { status: 500 },
    );
  }

  const createdAt = data.created_at as string;
  const item: VisitorReceiptItem = {
    receiptToken: createReceiptToken(data.id as string),
    content: data.content as string,
    source: data.source === "home" ? "home" : "ask",
    answer: null,
    isPublic: false,
    answeredAt: null,
    createdAt,
    dateLabel: formatDateLabel(createdAt),
    answeredDateLabel: null,
  };

  const existingCookieTokens = parseCookieReceiptTokens(
    req.cookies.get(RECEIPTS_COOKIE_NAME)?.value,
  );
  const mergedCookieValue = serializeCookieReceiptTokens([
    item.receiptToken,
    ...existingCookieTokens,
  ]);

  const res = NextResponse.json(
    { ok: true, item },
    { status: 201, headers: { "Cache-Control": "no-store" } },
  );
  res.cookies.set(RECEIPTS_COOKIE_NAME, mergedCookieValue, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: RECEIPTS_COOKIE_MAX_AGE,
  });
  return res;
}
