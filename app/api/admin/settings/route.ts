import { revalidatePath, revalidateTag } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { getAdminSupabase, isAdminAuthenticated } from "@/lib/admin-auth";
import { CACHE_TAG_SETTINGS } from "@/lib/cache-tags";

export const runtime = "nodejs";

export async function PUT(req: NextRequest) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }

  const supabase = getAdminSupabase();
  if (!supabase) {
    return NextResponse.json(
      { error: "尚未配置 Supabase 环境变量（NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY）" },
      { status: 500 }
    );
  }

  const body = (await req.json()) as {
    name?: string;
    bio?: string;
    location?: string;
    nowLines?: string[];
    clearSuggestion?: boolean;
  };

  if (body.clearSuggestion && body.name === undefined) {
    const { error } = await supabase
      .from("site_settings")
      .update({ now_suggestion: null })
      .eq("id", 1);
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    revalidateTag(CACHE_TAG_SETTINGS);
    revalidatePath("/");
    return NextResponse.json({ ok: true });
  }

  const updatePayload: Record<string, unknown> = {
    id: 1,
    name: (body.name || "Wincy").trim(),
    bio: (body.bio || "").trim(),
    location: (body.location || "").trim(),
    now_lines: Array.isArray(body.nowLines) ? body.nowLines : [],
    updated_at: new Date().toISOString(),
  };
  if (body.clearSuggestion) {
    updatePayload.now_suggestion = null;
  }

  const { error } = await supabase
    .from("site_settings")
    .upsert(updatePayload)
    .eq("id", 1);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  revalidateTag(CACHE_TAG_SETTINGS);
  revalidatePath("/");
  revalidatePath("/diary");
  revalidatePath("/fragments");
  revalidatePath("/ask");
  return NextResponse.json({ ok: true });
}
