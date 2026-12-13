import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { directory } from "@/lib/diary-server";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const entries = await directory();
    const tag = '"' + createHash("sha256").update(JSON.stringify(entries)).digest("hex") + '"';
    const headers = {
      "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300",
      ETag: tag,
    };
    if (request.headers.get("if-none-match") === tag) {
      return new Response(null, { status: 304, headers });
    }
    return NextResponse.json(entries, { headers });
  } catch {
    return new Response(null, { status: 503 });
  }
}
