import { NextResponse } from "next/server";
import {
  getAdminSupabase,
  isAdminAuthenticated,
  isAdminPasswordConfigured,
} from "@/lib/admin-auth";
import { DEFAULT_FRAGMENTS, DEFAULT_SETTINGS } from "@/lib/defaults";
import { createReceiptToken } from "@/lib/receipt";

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
      .select("*")
      .order("published_at", { ascending: false })
      .order("created_at", { ascending: false }),
    supabase
      .from("messages")
      .select("*")
      .order("created_at", { ascending: false }),
  ]);

  if (settingsRes.error || fragmentsRes.error || inboxRes.error) {
    return NextResponse.json({ error: "后台数据暂时不可用" }, { status: 503 });
  }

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
        nowSuggestion:
          Array.isArray(s.now_suggestion) && s.now_suggestion.length > 0
            ? s.now_suggestion
            : null,
      }
    : DEFAULT_SETTINGS;

  const fragments = Array.isArray(fragmentsRes.data)
    ? fragmentsRes.data.map((row) => ({
        id: row.id as string,
        dateLabel: row.date_label as string,
        content: row.content as string,
        source:
          row.source === "x_highlight"
            ? "x_highlight"
            : row.source === "ai_digest"
              ? "ai_digest"
              : "manual",
        status: row.status === "draft" ? "draft" : "published",
        tag: (row.tag as string | null) ?? null,
        sourceUrl: (row.source_url as string | null) ?? null,
        publishedAt: row.published_at as string,
      }))
    : [];

  const inbox = Array.isArray(inboxRes.data)
    ? inboxRes.data.map((row) => ({
        id: row.id,
        content: row.content,
        source: row.source,
        answer: row.answer,
        is_public: row.is_public,
        answered_at: row.answered_at,
        created_at: row.created_at,
        diary_id: row.diary_id,
        diary_date: row.diary_date,
        receipt_token: createReceiptToken(row.id as string),
      }))
    : [];

  return NextResponse.json({
    authenticated: true,
    passwordConfigured,
    supabaseConfigured: true,
    settings,
    fragments,
    inbox,
  });
}
