import { revalidatePath, revalidateTag } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { getAdminSupabase, isAdminAuthenticated } from "@/lib/admin-auth";
import { CACHE_TAG_FRAGMENTS } from "@/lib/cache-tags";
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

  const body = (await req.json()) as {
    dateLabel?: string;
    content?: string;
    tag?: string;
  };
  const content = (body.content || "").trim();
  if (!content) {
    return NextResponse.json({ error: "内容不能为空" }, { status: 400 });
  }

  const nowIso = new Date().toISOString();
  const { data, error } = await supabase
    .from("fragments")
    .insert({
      date_label: (body.dateLabel || "").trim() || formatDateLabel(nowIso),
      content,
      source: "manual",
      status: "published",
      tag: (body.tag || "").trim() || null,
      published_at: nowIso,
    })
    .select("id, date_label, content, source, status, tag, source_url, published_at")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  revalidateTag(CACHE_TAG_FRAGMENTS);
  revalidatePath("/fragments");
  return NextResponse.json({
    ok: true,
    fragment: data
      ? {
          id: data.id as string,
          dateLabel: data.date_label as string,
          content: data.content as string,
          source: "manual" as const,
          status: "published" as const,
          tag: (data.tag as string | null) ?? null,
          sourceUrl: (data.source_url as string | null) ?? null,
          publishedAt: data.published_at as string,
        }
      : undefined,
  });
}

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
    content?: string;
    dateLabel?: string;
    tag?: string | null;
    status?: "draft" | "published";
  };

  if (!body.id) {
    return NextResponse.json({ error: "缺少 id" }, { status: 400 });
  }

  const patch: Record<string, unknown> = {};
  if (typeof body.content === "string") patch.content = body.content.trim();
  if (typeof body.dateLabel === "string") patch.date_label = body.dateLabel.trim();
  if (body.tag !== undefined) patch.tag = body.tag ? body.tag.trim() : null;
  if (body.status === "draft" || body.status === "published") {
    patch.status = body.status;
    if (body.status === "published") {
      patch.published_at = new Date().toISOString();
    }
  }

  const { error } = await supabase.from("fragments").update(patch).eq("id", body.id);
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  revalidateTag(CACHE_TAG_FRAGMENTS);
  revalidatePath("/fragments");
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

  revalidateTag(CACHE_TAG_FRAGMENTS);
  revalidatePath("/fragments");
  return NextResponse.json({ ok: true });
}
