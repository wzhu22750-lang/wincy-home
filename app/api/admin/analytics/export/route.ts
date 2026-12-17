import { NextResponse } from "next/server";
import { getAdminSupabase, isAdminAuthenticated } from "@/lib/admin-auth";
import { FEATURED_META_ID, STATS_META_ID } from "@/lib/diary-server";

export const dynamic = "force-dynamic";

function csvCell(val: unknown): string {
  if (val === null || val === undefined) return "";
  const s = String(val);
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function toBeijingIso(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const bj = new Date(d.getTime() + 8 * 3600000);
  return bj.toISOString().replace("T", " ").slice(0, 19);
}

export async function GET() {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }

  const db = getAdminSupabase();
  if (!db) {
    return NextResponse.json({ error: "数据库暂不可用" }, { status: 503 });
  }

  // Fetch diary metadata for enrichment
  const { data: diaries } = await db
    .from("diary_entries")
    .select("id,date,title,mode,body")
    .neq("id", FEATURED_META_ID)
    .neq("id", STATS_META_ID);

  const diaryMap = new Map<
    string,
    { date: string; title: string; mode: string; chars: number }
  >();
  for (const d of diaries ?? []) {
    diaryMap.set(d.id as string, {
      date: (d.date as string) || "",
      title: (d.title as string) || "",
      mode: (d.mode as string) || "",
      chars: typeof d.body === "string" ? d.body.length : 0,
    });
  }

  // Paginate all analytics_events rows
  type EventRow = {
    id: number;
    created_at: string;
    visitor_id: string;
    session_id: string;
    event_type: string;
    path: string;
    diary_id: string | null;
    entry_src: string | null;
    referrer: string | null;
    device: string | null;
    duration_ms: number | null;
    max_scroll: number | null;
  };
  const rows: EventRow[] = [];
  const pageSize = 1000;

  for (let offset = 0; offset < 50000; offset += pageSize) {
    const { data, error } = await db
      .from("analytics_events")
      .select(
        "id,created_at,visitor_id,session_id,event_type,path,diary_id,entry_src,referrer,device,duration_ms,max_scroll",
      )
      .order("created_at", { ascending: false })
      .range(offset, offset + pageSize - 1);

    if (error) {
      return NextResponse.json(
        {
          error:
            "analytics_events 表尚未创建，请先在 Supabase SQL Editor 中执行迁移脚本。",
        },
        { status: 503 },
      );
    }
    if (!data || data.length === 0) break;
    rows.push(...(data as unknown as EventRow[]));
    if (data.length < pageSize) break;
  }

  const header = [
    "id",
    "created_at",
    "beijing_time",
    "visitor_id",
    "session_id",
    "event_type",
    "path",
    "diary_id",
    "diary_date",
    "diary_title",
    "diary_mode",
    "diary_chars",
    "entry_src",
    "referrer",
    "device",
    "duration_ms",
    "max_scroll",
  ];

  const lines = [header.join(",")];
  for (const r of rows) {
    const d = r.diary_id ? diaryMap.get(r.diary_id) : undefined;
    lines.push(
      [
        r.id,
        r.created_at,
        toBeijingIso(r.created_at),
        r.visitor_id,
        r.session_id,
        r.event_type,
        r.path,
        r.diary_id ?? "",
        d?.date ?? "",
        d?.title ?? "",
        d?.mode ?? "",
        d?.chars ?? "",
        r.entry_src ?? "",
        r.referrer ?? "",
        r.device ?? "",
        r.duration_ms ?? "",
        r.max_scroll ?? "",
      ]
        .map(csvCell)
        .join(","),
    );
  }

  const today = toBeijingIso(new Date().toISOString()).slice(0, 10);
  const csv = "\uFEFF" + lines.join("\n");

  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="wincy-analytics-${today}.csv"`,
      "Cache-Control": "private, no-store",
    },
  });
}
