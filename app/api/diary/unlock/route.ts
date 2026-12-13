import { NextResponse } from "next/server";
import {
  createDiaryUnlockToken,
  DIARY_UNLOCK_COOKIE_NAME,
  isDiaryPasswordConfigured,
  verifyDiaryPassword,
} from "@/lib/diary-auth";

export async function POST(request: Request) {
  if (!isDiaryPasswordConfigured()) {
    return NextResponse.json(
      { error: "尚未配置日记本解锁密码（DIARY_PASSWORD）。" },
      { status: 503 },
    );
  }

  let body: { password?: unknown };
  try {
    body = (await request.json()) as { password?: unknown };
  } catch {
    return NextResponse.json({ error: "请求格式不正确。" }, { status: 400 });
  }

  const password = typeof body.password === "string" ? body.password.trim() : "";
  if (!password || !verifyDiaryPassword(password)) {
    return NextResponse.json({ error: "密码不正确。" }, { status: 401 });
  }

  const token = createDiaryUnlockToken();
  const res = NextResponse.json({ unlocked: true });
  res.cookies.set(DIARY_UNLOCK_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 30 * 24 * 60 * 60,
  });
  return res;
}

export async function DELETE() {
  const res = NextResponse.json({ unlocked: false });
  res.cookies.set(DIARY_UNLOCK_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
  return res;
}
