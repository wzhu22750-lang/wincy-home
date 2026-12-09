import { NextRequest, NextResponse } from "next/server";
import { getAdminSupabase, isAdminAuthenticated } from "@/lib/admin-auth";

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
  };

  const { error } = await supabase
    .from("site_settings")
    .upsert({
      id: 1,
      name: (body.name || "Wincy").trim(),
      bio: (body.bio || "").trim(),
      location: (body.location || "").trim(),
      now_lines: Array.isArray(body.nowLines) ? body.nowLines : [],
      updated_at: new Date().toISOString(),
    })
    .eq("id", 1);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
