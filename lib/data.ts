import { DEFAULT_FRAGMENTS, DEFAULT_QA, DEFAULT_SETTINGS } from "./defaults";
import { parseReplyContent } from "./reply-format";
import { formatDateLabel, getServerSupabase } from "./supabase";
import type { FragmentItem, PublicQAItem, SiteSettings } from "./types";

export async function getSiteSettings(): Promise<SiteSettings> {
  const supabase = getServerSupabase();
  if (!supabase) return DEFAULT_SETTINGS;

  const { data } = await supabase
    .from("site_settings")
    .select("*")
    .eq("id", 1)
    .maybeSingle();

  if (!data) return DEFAULT_SETTINGS;

  return {
    name: data.name || DEFAULT_SETTINGS.name,
    bio: data.bio || DEFAULT_SETTINGS.bio,
    location: data.location || DEFAULT_SETTINGS.location,
    xUrl: data.x_url || DEFAULT_SETTINGS.xUrl,
    xHandle: data.x_handle || DEFAULT_SETTINGS.xHandle,
    nowLines:
      Array.isArray(data.now_lines) && data.now_lines.length > 0
        ? (data.now_lines as string[])
        : DEFAULT_SETTINGS.nowLines,
  };
}

export async function getFragments(): Promise<FragmentItem[]> {
  const supabase = getServerSupabase();
  if (!supabase) return DEFAULT_FRAGMENTS;

  const { data, error } = await supabase
    .from("fragments")
    .select("*")
    .order("published_at", { ascending: false })
    .order("created_at", { ascending: false });

  if (error || !data) return DEFAULT_FRAGMENTS;

  return data
    .filter((row) => !row.status || row.status === "published")
    .map((row) => ({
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
    }));
}

export async function getPublicQA(): Promise<PublicQAItem[]> {
  const supabase = getServerSupabase();
  if (!supabase) return DEFAULT_QA;

  const { data, error } = await supabase
    .from("messages")
    .select("id, content, answer, answered_at, created_at")
    .eq("is_public", true)
    .order("answered_at", { ascending: false, nullsFirst: false });

  if (error || !data) return DEFAULT_QA;

  return data
    .filter((row) => parseReplyContent(row.answer as string | null).hasContent)
    .map((row) => ({
      id: row.id as string,
      dateLabel: formatDateLabel((row.answered_at as string) || (row.created_at as string)),
      question: row.content as string,
      answer: row.answer as string,
    }));
}
