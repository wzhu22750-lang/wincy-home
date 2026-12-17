import { NextResponse } from "next/server";
import { getAdminSupabase, isAdminAuthenticated } from "@/lib/admin-auth";
import { isDiaryUnlocked } from "@/lib/diary-auth";
import {
  diaryId,
  FEATURED_META_ID,
  recordDiaryStat,
  STATS_META_ID,
} from "@/lib/diary-server";

export const dynamic = "force-dynamic";

const ALLOWED_EVENTS = new Set([
  "page_view",
  "diary_view",
  "diary_leave",
  "diary_complete",
  "unlock_ok",
  "unlock_fail",
  "note_submit",
  "letter_submit",
]);

function cleanStr(val: unknown, maxLen: number): string | null {
  if (typeof val !== "string") return null;
  const s = val.trim();
  if (!s) return null;
  return s.slice(0, maxLen);
}

function cleanReferrer(raw: unknown): string | null {
  if (typeof raw !== "string" || !raw.trim()) return null;
  try {
    const u = new URL(raw.trim());
    return u.hostname.slice(0, 120);
  } catch {
    return raw.trim().slice(0, 120);
  }
}

export async function POST(request: Request) {
  // Always exclude the site owner when logged in as admin.
  if (await isAdminAuthenticated()) {
    return NextResponse.json({ ignored: true });
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const eventType = typeof body.eventType === "string" ? body.eventType : "";
  const visitorId = cleanStr(body.visitorId, 64);
  const sessionId = cleanStr(body.sessionId, 64);
  const path = cleanStr(body.path, 200);

  if (
    !ALLOWED_EVENTS.has(eventType) ||
    !visitorId ||
    visitorId.length < 8 ||
    !sessionId ||
    sessionId.length < 8 ||
    !path ||
    !path.startsWith("/")
  ) {
    return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
  }

  const rawDiaryId = typeof body.diaryId === "string" ? body.diaryId.toLowerCase() : null;
  const validDiaryId =
    rawDiaryId &&
    diaryId.test(rawDiaryId) &&
    rawDiaryId !== FEATURED_META_ID &&
    rawDiaryId !== STATS_META_ID
      ? rawDiaryId
      : null;

  const entrySrc = cleanStr(body.entrySrc, 40);
  const referrer = cleanReferrer(body.referrer);
  const device = body.device === "mobile" ? "mobile" : body.device === "desktop" ? "desktop" : null;

  const rawDuration = typeof body.durationMs === "number" ? Math.round(body.durationMs) : null;
  const durationMs =
    rawDuration !== null && Number.isFinite(rawDuration) && rawDuration >= 0
      ? Math.min(7200000, rawDuration)
      : null;

  const rawScroll = typeof body.maxScroll === "number" ? Math.round(body.maxScroll) : null;
  const maxScroll =
    rawScroll !== null && Number.isFinite(rawScroll)
      ? Math.max(0, Math.min(100, rawScroll))
      : null;

  const db = getAdminSupabase();
  if (!db) return NextResponse.json({ ignored: true });

  // Verify diary existence & visibility before recording diary-scoped events
  let verifiedDiaryId: string | null = null;
  if (validDiaryId) {
    const unlocked = await isDiaryUnlocked();
    const { data: entry } = await db
      .from("diary_entries")
      .select("id")
      .eq("id", validDiaryId)
      .in("mode", unlocked ? ["public", "locked"] : ["public"])
      .maybeSingle();
    if (entry) {
      verifiedDiaryId = entry.id as string;
    } else if (
      eventType === "diary_view" ||
      eventType === "diary_complete" ||
      eventType === "diary_leave"
    ) {
      return NextResponse.json({ ignored: true });
    }
  }

  // Keep the lightweight per-diary counter in sync for diary_view / diary_complete
  const tasks: Promise<unknown>[] = [];
  if (verifiedDiaryId && eventType === "diary_view") {
    tasks.push(recordDiaryStat(verifiedDiaryId, "view"));
  } else if (verifiedDiaryId && eventType === "diary_complete") {
    tasks.push(recordDiaryStat(verifiedDiaryId, "complete"));
  }

  tasks.push(
    Promise.resolve(
      db.from("analytics_events").insert({
        visitor_id: visitorId,
        session_id: sessionId,
        event_type: eventType,
        path,
        diary_id: verifiedDiaryId,
        entry_src: entrySrc,
        referrer,
        device,
        duration_ms: durationMs,
        max_scroll: maxScroll,
      }),
    ),
  );

  await Promise.allSettled(tasks);
  return NextResponse.json({ ok: true });
}
