import { NextRequest, NextResponse } from "next/server";
import { getAdminSupabase, isAdminAuthenticated } from "@/lib/admin-auth";
import { createReceiptToken } from "@/lib/receipt";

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
    isPublic?: boolean;
  };
  if (!body.id) {
    return NextResponse.json({ error: "缺少 id" }, { status: 400 });
  }

  const answerText = (body.answer || "").trim();
  const isPublic = Boolean(body.isPublic) && Boolean(answerText);
  const answeredAt = answerText ? new Date().toISOString() : null;

  const { error } = await supabase
    .from("messages")
    .update({
      answer: answerText || null,
      is_public: isPublic,
      answered_at: answeredAt,
    })
    .eq("id", body.id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({
    ok: true,
    isPublic,
    answer: answerText || null,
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

  return NextResponse.json({ ok: true });
}
