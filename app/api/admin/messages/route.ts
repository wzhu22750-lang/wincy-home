import { revalidatePath, revalidateTag } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { getAdminSupabase, isAdminAuthenticated } from "@/lib/admin-auth";
import { CACHE_TAG_PUBLIC_QA } from "@/lib/cache-tags";
import { createReceiptToken } from "@/lib/receipt";
import {
  parseReplyContent,
  serializeReplyContent,
  type ReplyFontStyle,
  type ReplyInkData,
} from "@/lib/reply-format";

export const runtime = "nodejs";

export async function PATCH(req: NextRequest) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }

  const supabase = getAdminSupabase();
  if (!supabase) {
    return NextResponse.json({ error: "尚未配置 Supabase" }, { status: 500 });
  }

  const body = (await req.json()) as {
    id?: string;
    answer?: string;
    font?: ReplyFontStyle;
    ink?: ReplyInkData | null;
    isPublic?: boolean;
  };
  if (!body.id) {
    return NextResponse.json({ error: "缺少 id" }, { status: 400 });
  }

  const hasStructuredFields = "font" in body || "ink" in body;
  const serializedAnswer = hasStructuredFields
    ? serializeReplyContent({
        text: body.answer,
        font: body.font,
        ink: body.ink,
      })
    : serializeReplyContent(parseReplyContent(body.answer));

  const isPublic = Boolean(body.isPublic) && Boolean(serializedAnswer);
  const answeredAt = serializedAnswer ? new Date().toISOString() : null;

  if (isPublic) {
    const { data: letter, error: readError } = await supabase.from("messages")
      .select("*").eq("id", body.id).maybeSingle();
    if (readError || !letter) return NextResponse.json({error:"留言不可用"}, {status:404});
    if (letter.diary_date) return NextResponse.json({error:"日记回信只能私密回复"}, {status:400});
  }

  const { error } = await supabase
    .from("messages")
    .update({
      answer: serializedAnswer,
      is_public: isPublic,
      answered_at: answeredAt,
    })
    .eq("id", body.id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  revalidateTag(CACHE_TAG_PUBLIC_QA);
  revalidatePath("/ask");

  return NextResponse.json({
    ok: true,
    isPublic,
    answer: serializedAnswer,
    answeredAt,
    receiptToken: createReceiptToken(body.id),
  });
}

export async function DELETE(req: NextRequest) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }

  const supabase = getAdminSupabase();
  if (!supabase) {
    return NextResponse.json({ error: "尚未配置 Supabase" }, { status: 500 });
  }

  const id = req.nextUrl.searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "缺少 id" }, { status: 400 });
  }

  const { error } = await supabase.from("messages").delete().eq("id", id);
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  revalidateTag(CACHE_TAG_PUBLIC_QA);
  revalidatePath("/ask");
  return NextResponse.json({ ok: true });
}
