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

export async function POST(request: Request) {
  // Exclude the site owner's own views whenever logged in as admin.
  if (await isAdminAuthenticated()) {
    return NextResponse.json({ ignored: true });
  }

  let body: { id?: unknown; type?: unknown };
  try {
    body = (await request.json()) as { id?: unknown; type?: unknown };
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const id = typeof body.id === "string" ? body.id.toLowerCase() : "";
  const type = body.type === "complete" ? "complete" : body.type === "view" ? "view" : null;
  if (
    !type ||
    !diaryId.test(id) ||
    id === FEATURED_META_ID ||
    id === STATS_META_ID
  ) {
    return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
  }

  const db = getAdminSupabase();
  if (!db) return NextResponse.json({ ignored: true });

  const unlocked = await isDiaryUnlocked();
  const { data: entry } = await db
    .from("diary_entries")
    .select("id")
    .eq("id", id)
    .in("mode", unlocked ? ["public", "locked"] : ["public"])
    .maybeSingle();

  if (!entry) {
    return NextResponse.json({ ignored: true });
  }

  await recordDiaryStat(id, type);
  return NextResponse.json({ ok: true });
}
