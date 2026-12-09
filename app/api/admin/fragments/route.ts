import { NextRequest, NextResponse } from "next/server";
import { getAdminSupabase, isAdminAuthenticated } from "@/lib/admin-auth";
import { formatDateLabel } from "@/lib/supabase";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }

  const supabase = getAdminSupabase();
  if (!supabase) {
    return NextResponse.json({ error: "尚未配置 Supabase" }, { status: 500 });
  }

  const body = (await req.json()) as { dateLabel?: string; content?: string };
  const content = (body.content || "").trim();
  if (!content) {
    return NextResponse.json({ error: "内容不能为空" }, { status: 400 });
  }

  const nowIso = new Date().toISOString();
  const { error } = await supabase.from("fragments").insert({
    date_label: (body.dateLabel || "").trim() || formatDateLabel(nowIso),
    content,
    source: "manual",
    published_at: nowIso,
  });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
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

  const { error } = await supabase.from("fragments").delete().eq("id", id);
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
