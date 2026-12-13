import { NextRequest, NextResponse } from "next/server";
import { diaryId } from "@/lib/diary-server";
import { getAdminSupabase } from "@/lib/admin-auth";
import {
  RECEIPTS_COOKIE_NAME,
  applyReceiptsCookies,
  createReceiptToken,
  parseCookieReceiptTokens,
} from "@/lib/receipt";
import { formatDateLabel } from "@/lib/supabase";
import type { VisitorReceiptItem } from "@/lib/types";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  let body: { content?: unknown; source?: unknown; diaryId?: unknown };
  try {
    body = await req.json();
    if (!body || typeof body !== "object") throw new Error();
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

  let diary: { diary_id: string; diary_date: string } | undefined;
  if (body.diaryId !== undefined) {
    if (source !== "ask" || typeof body.diaryId !== "string" || !diaryId.test(body.diaryId)) {
      return NextResponse.json({ error: "日记参数无效。" }, { status: 400 });
    }
    const { data: entry, error: lookupError } = await supabase.from("diary_entries")
      .select("id,date").eq("id", body.diaryId).eq("mode", "public").maybeSingle();
    if (lookupError) return NextResponse.json({error:"暂时无法寄出。"}, {status:503});
    if (!entry) return NextResponse.json({error:"这篇日记已不可见。"}, {status:404});
    diary = { diary_id: entry.id, diary_date: entry.date };
  }

  const { data, error } = await supabase
    .from("messages")
    .insert({
      ...diary,
      content: text,
      source,
      is_public: false,
      answer: null,
    })
    .select("id, content, source, created_at")
    .single();

  if (error || !data) {
    return NextResponse.json(
      { error: "寄出失败，请稍后再试。" },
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

  const res = NextResponse.json(
    { ok: true, item },
    { status: 201, headers: { "Cache-Control": "no-store" } },
  );
  applyReceiptsCookies(res, [item.receiptToken, ...existingCookieTokens]);
  return res;
}
