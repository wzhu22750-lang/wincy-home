import crypto from "node:crypto";
import { revalidatePath, revalidateTag } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import { curatePostsWithAI, isAiConfigured, type RawPostInput } from "@/lib/ai-curator";
import { CACHE_TAG_FRAGMENTS, CACHE_TAG_SETTINGS } from "@/lib/cache-tags";
import { formatDateLabel } from "@/lib/supabase";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface SyncedFragmentRow {
  external_id: string;
  content: string;
  source: "x_highlight" | "ai_digest";
  status: "draft" | "published";
  tag: string | null;
  source_url: string | null;
  published_at: string;
  date_label: string;
}

function stripHtml(html: string): string {
  return String(html || "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/https?:\/\/t\.co\/\w+/g, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function extractTag(block: string, tag: string): string {
  const re = new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, "i");
  const match = block.match(re);
  if (!match) return "";
  return match[1].replace(/^<!\[CDATA\[([\s\S]*?)\]\]>$/i, "$1").trim();
}

function extractTweetIdFromUrl(url: string | null): string | null {
  const match = String(url || "").match(/status\/(\d+)/i);
  return match ? match[1] : null;
}

function parseRssOrAtom(xmlText: string): SyncedFragmentRow[] {
  const items: SyncedFragmentRow[] = [];
  const itemMatches = xmlText.match(/<item[\s\S]*?<\/item>/gi) || [];
  const entryMatches = itemMatches.length ? [] : xmlText.match(/<entry[\s\S]*?<\/entry>/gi) || [];
  const blocks = itemMatches.length ? itemMatches : entryMatches;

  for (const block of blocks) {
    const rawDesc =
      extractTag(block, "description") ||
      extractTag(block, "content:encoded") ||
      extractTag(block, "content") ||
      extractTag(block, "summary") ||
      extractTag(block, "title");
    const content = stripHtml(rawDesc);
    if (!content) continue;

    let link = extractTag(block, "link");
    if (!link) {
      const hrefMatch = block.match(/<link[^>]+href=["']([^"']+)["']/i);
      if (hrefMatch) link = hrefMatch[1];
    }

    const guid = extractTag(block, "guid") || extractTag(block, "id") || link;
    const rawDate =
      extractTag(block, "pubDate") ||
      extractTag(block, "published") ||
      extractTag(block, "updated") ||
      new Date().toISOString();

    const parsedDate = new Date(rawDate);
    const publishedAt = Number.isNaN(parsedDate.getTime())
      ? new Date().toISOString()
      : parsedDate.toISOString();

    const tweetId = extractTweetIdFromUrl(link) || extractTweetIdFromUrl(guid);
    const externalId = tweetId ? `x_${tweetId}` : `feed_${guid || publishedAt}`;

    items.push({
      external_id: externalId,
      content: content.slice(0, 2000),
      source: "x_highlight",
      status: "draft",
      tag: null,
      source_url: link || null,
      published_at: publishedAt,
      date_label: formatDateLabel(publishedAt),
    });
  }

  return items;
}

function parseJsonFeed(json: Record<string, unknown>): SyncedFragmentRow[] {
  const rawItems = Array.isArray(json.items)
    ? json.items
    : Array.isArray(json.data)
      ? json.data
      : [];

  const result: SyncedFragmentRow[] = [];
  for (const raw of rawItems) {
    if (!raw || typeof raw !== "object") continue;
    const item = raw as Record<string, unknown>;
    const content = stripHtml(
      String(item.content_text || item.content_html || item.text || item.title || "")
    );
    if (!content) continue;

    const link = (item.url || item.external_url || null) as string | null;
    const rawDate = String(item.date_published || item.created_at || new Date().toISOString());
    const parsedDate = new Date(rawDate);
    const publishedAt = Number.isNaN(parsedDate.getTime())
      ? new Date().toISOString()
      : parsedDate.toISOString();
    const tweetId = (item.id as string | undefined) || extractTweetIdFromUrl(link);

    result.push({
      external_id: tweetId ? `x_${tweetId}` : `feed_${link || publishedAt}`,
      content: content.slice(0, 2000),
      source: "x_highlight",
      status: "draft",
      tag: null,
      source_url: link,
      published_at: publishedAt,
      date_label: formatDateLabel(publishedAt),
    });
  }

  return result;
}

async function fetchFromFeedUrl(feedUrl: string): Promise<SyncedFragmentRow[]> {
  const res = await fetch(feedUrl, {
    headers: {
      "User-Agent": "WincyHomeSync/1.0",
      Accept:
        "application/rss+xml, application/atom+xml, application/json, application/xml, text/xml",
    },
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`订阅源请求失败 (${res.status})`);
  }
  const text = (await res.text()).trim();
  if (text.startsWith("{") || text.startsWith("[")) {
    return parseJsonFeed(JSON.parse(text) as Record<string, unknown>);
  }
  return parseRssOrAtom(text);
}

async function fetchFromXApi(
  bearerToken: string,
  userId: string,
  username?: string
): Promise<SyncedFragmentRow[]> {
  const url = `https://api.x.com/2/users/${encodeURIComponent(
    userId
  )}/tweets?max_results=20&exclude=retweets,replies&tweet.fields=created_at`;
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${bearerToken}` },
    cache: "no-store",
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`X API 请求失败 (${res.status}): ${errText.slice(0, 160)}`);
  }
  const json = (await res.json()) as {
    data?: Array<{ id: string; text: string; created_at?: string }>;
  };
  const tweets = Array.isArray(json.data) ? json.data : [];
  const handle = username || "wincy66";

  const rows: SyncedFragmentRow[] = [];
  for (const t of tweets) {
    const content = stripHtml(t.text);
    if (!content) continue;
    const publishedAt = t.created_at || new Date().toISOString();
    rows.push({
      external_id: `x_${t.id}`,
      content: content.slice(0, 2000),
      source: "x_highlight",
      status: "draft",
      tag: null,
      source_url: `https://x.com/${handle}/status/${t.id}`,
      published_at: publishedAt,
      date_label: formatDateLabel(publishedAt),
    });
  }
  return rows;
}

async function authorizeRequest(req: NextRequest): Promise<boolean> {
  const authHeader = req.headers.get("authorization") || "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";

  if (process.env.CRON_SECRET && token && token === process.env.CRON_SECRET) {
    return true;
  }

  if (await isAdminAuthenticated()) {
    return true;
  }

  return false;
}

function shortHash(text: string): string {
  return crypto.createHash("sha256").update(text).digest("hex").slice(0, 14);
}

async function handleSync(req: NextRequest) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    return NextResponse.json(
      { error: "缺少 NEXT_PUBLIC_SUPABASE_URL 或 SUPABASE_SERVICE_ROLE_KEY 环境变量" },
      { status: 500 }
    );
  }

  const ok = await authorizeRequest(req);
  if (!ok) {
    return NextResponse.json({ error: "未授权的同步请求" }, { status: 401 });
  }

  // 支持后台直接粘贴文本让 AI 整理，也支持定时拉取 X 订阅源
  let rawText = "";
  if (req.method === "POST") {
    try {
      const body = (await req.json()) as { rawText?: string };
      rawText = typeof body?.rawText === "string" ? body.rawText.trim() : "";
    } catch {
      // 无 body 时走自动拉取模式
    }
  }

  try {
    const adminSupabase = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false },
    });

    let rawPosts: RawPostInput[] = [];
    let fetchedRows: SyncedFragmentRow[] = [];

    if (rawText) {
      const today = formatDateLabel(new Date().toISOString());
      rawPosts = rawText
        .split(/\n{2,}/)
        .map((chunk) => chunk.trim())
        .filter(Boolean)
        .map((content) => ({ dateLabel: today, content, sourceUrl: null }));
    } else if (process.env.X_HIGHLIGHTS_FEED_URL) {
      fetchedRows = await fetchFromFeedUrl(process.env.X_HIGHLIGHTS_FEED_URL);
      rawPosts = fetchedRows.map((r) => ({
        dateLabel: r.date_label,
        content: r.content,
        sourceUrl: r.source_url,
      }));
    } else if (process.env.X_BEARER_TOKEN && process.env.X_USER_ID) {
      fetchedRows = await fetchFromXApi(
        process.env.X_BEARER_TOKEN,
        process.env.X_USER_ID,
        process.env.X_USERNAME
      );
      rawPosts = fetchedRows.map((r) => ({
        dateLabel: r.date_label,
        content: r.content,
        sourceUrl: r.source_url,
      }));
    } else {
      return NextResponse.json(
        {
          error:
            "尚未配置 X 数据源（X_HIGHLIGHTS_FEED_URL），你可以先在下方「粘贴动态让 AI 整理」里直接贴入近期推文体验。",
        },
        { status: 400 }
      );
    }

    if (rawPosts.length === 0) {
      return NextResponse.json({ synced: 0, mode: "empty", message: "暂未读取到新内容" });
    }

    const nowIso = new Date().toISOString();
    let rowsToSave: SyncedFragmentRow[] = [];
    let hasNowSuggestion = false;

    if (isAiConfigured()) {
      const curated = await curatePostsWithAI(rawPosts);

      if (curated.digest?.content) {
        rowsToSave.push({
          external_id: `ai_digest_${shortHash(curated.digest.dateLabel + curated.digest.content)}`,
          date_label: curated.digest.dateLabel || formatDateLabel(nowIso),
          content: curated.digest.content.slice(0, 2000),
          source: "ai_digest",
          status: "draft",
          tag: curated.digest.tag || "周记",
          source_url: null,
          published_at: nowIso,
        });
      }

      for (const pick of curated.picks) {
        rowsToSave.push({
          external_id: `ai_pick_${shortHash(pick.content)}`,
          date_label: pick.dateLabel || formatDateLabel(nowIso),
          content: pick.content.slice(0, 2000),
          source: "x_highlight",
          status: "draft",
          tag: pick.tag || null,
          source_url: pick.sourceUrl || null,
          published_at: nowIso,
        });
      }

      if (curated.nowSuggestion && curated.nowSuggestion.length > 0) {
        await adminSupabase
          .from("site_settings")
          .update({ now_suggestion: curated.nowSuggestion })
          .eq("id", 1);
        hasNowSuggestion = true;
      }
    } else if (fetchedRows.length > 0) {
      // 未配置 AI Key 时，直接把拉取到的 X 亮点存成待审核草稿
      rowsToSave = fetchedRows;
    } else {
      return NextResponse.json(
        {
          error:
            "尚未配置 AI 密钥，请在 Vercel 环境变量添加 GEMINI_API_KEY 或 OPENAI_API_KEY（支持 DeepSeek / OpenAI）。",
        },
        { status: 400 }
      );
    }

    if (rowsToSave.length === 0) {
      return NextResponse.json({
        synced: 0,
        hasNowSuggestion,
        message: "AI 判断近期没有需要归档的新内容。",
      });
    }

    const { data, error } = await adminSupabase
      .from("fragments")
      .upsert(rowsToSave, { onConflict: "external_id", ignoreDuplicates: true })
      .select("id");

    if (error) {
      throw new Error(`写入 Supabase 失败: ${error.message}`);
    }

    revalidateTag(CACHE_TAG_FRAGMENTS);
    revalidateTag(CACHE_TAG_SETTINGS);
    revalidatePath("/fragments");

    return NextResponse.json({
      synced: data?.length ?? rowsToSave.length,
      usedAi: isAiConfigured(),
      hasNowSuggestion,
      updatedAt: nowIso,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "同步整理过程中出现错误" },
      { status: 500 }
    );
  }
}

export async function GET(req: NextRequest) {
  return handleSync(req);
}

export async function POST(req: NextRequest) {
  return handleSync(req);
}
