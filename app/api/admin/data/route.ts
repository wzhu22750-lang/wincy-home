import { NextResponse } from "next/server";
import {
  getAdminSupabase,
  isAdminAuthenticated,
  isAdminPasswordConfigured,
} from "@/lib/admin-auth";
import { DEFAULT_FRAGMENTS, DEFAULT_SETTINGS } from "@/lib/defaults";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const passwordConfigured = isAdminPasswordConfigured();
  const authenticated = await isAdminAuthenticated();

  if (!authenticated) {
    return NextResponse.json({
      authenticated: false,
      passwordConfigured,
      supabaseConfigured: Boolean(getAdminSupabase()),
    });
  }

  const supabase = getAdminSupabase();
  if (!supabase) {
    return NextResponse.json({
      authenticated: true,
      passwordConfigured,
      supabaseConfigured: false,
      settings: DEFAULT_SETTINGS,
      fragments: DEFAULT_FRAGMENTS,
      inbox: [],
    });
  }

  const [settingsRes, fragmentsRes, inboxRes] = await Promise.all([
    supabase.from("site_settings").select("*").eq("id", 1).maybeSingle(),
    supabase
      .from("fragments")
      .select("id, date_label, content, source, source_url, published_at")
      .order("published_at", { ascending: false })
      .order("created_at", { ascending: false }),
    supabase.from("messages").select("*").order("created_at", { ascending: false }),
  ]);

  const s = settingsRes.data;
  const settings = s
    ? {
        name: s.name || DEFAULT_SETTINGS.name,
        bio: s.bio || DEFAULT_SETTINGS.bio,
        location: s.location || DEFAULT_SETTINGS.location,
        xUrl: s.x_url || DEFAULT_SETTINGS.xUrl,
        xHandle: s.x_handle || DEFAULT_SETTINGS.xHandle,
        nowLines:
          Array.isArray(s.now_lines) && s.now_lines.length > 0
            ? s.now_lines
            : DEFAULT_SETTINGS.nowLines,
      }
    : DEFAULT_SETTINGS;

  const fragments = Array.isArray(fragmentsRes.data)
    ? fragmentsRes.data.map((row) => ({
        id: row.id as string,
        dateLabel: row.date_label as string,
        content: row.content as string,
        source: row.source === "x_highlight" ? "x_highlight" : "manual",
        sourceUrl: (row.source_url as string | null) ?? null,
        publishedAt: row.published_at as string,
      }))
    : [];

  return NextResponse.json({
    authenticated: true,
    passwordConfigured,
    supabaseConfigured: true,
    settings,
    fragments,
    inbox: Array.isArray(inboxRes.data) ? inboxRes.data : [],
  });
}
