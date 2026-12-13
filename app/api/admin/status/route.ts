import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/admin-auth";

export const dynamic = "force-dynamic";

export async function GET() {
  const admin = await isAdminAuthenticated();
  return NextResponse.json(
    { admin },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
