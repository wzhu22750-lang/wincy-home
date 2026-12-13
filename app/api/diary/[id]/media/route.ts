import { NextRequest, NextResponse } from "next/server";
import { getAdminSupabase } from "@/lib/admin-auth";
import { isDiaryUnlocked } from "@/lib/diary-auth";
import { diaryId } from "@/lib/diary-server";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const db = getAdminSupabase();
  if (!db || !diaryId.test(id)) return new Response(null, { status: 404 });
  const unlocked = await isDiaryUnlocked();
  const { data, error } = await db
    .from("diary_entries")
    .select("image,ink,revision,mode")
    .eq("id", id)
    .in("mode", unlocked ? ["public", "locked"] : ["public"])
    .maybeSingle();
  if (error) return new Response(null, { status: 503 });
  if (!data) return new Response(null, { status: 404 });

  const requestedVersion = request.nextUrl.searchParams.get("v");
  const isImmutable =
    requestedVersion !== null && String(data.revision) === requestedVersion;

  return NextResponse.json(
    { image: data.image, ink: data.ink },
    {
      headers: {
        "Cache-Control":
          data.mode === "locked"
            ? "private, no-store"
            : isImmutable
              ? "public, max-age=31536000, s-maxage=31536000, immutable"
              : "public, max-age=60, s-maxage=300, stale-while-revalidate=3600",
      },
    },
  );
}
