import Link from "next/link";
import { DiaryArticle } from "@/components/DiaryArticle";
import { diaryId, entryFields } from "@/lib/diary-server";
import { notFound, redirect } from "next/navigation";
import { DiaryManager } from "@/components/DiaryManager";
import { getAdminSupabase, isAdminAuthenticated } from "@/lib/admin-auth";

export const dynamic = "force-dynamic";
export const metadata = { title: "日记管理 · Wincy", robots: { index: false, follow: false } };

export default async function DiaryAdmin({
  searchParams,
}: {
  searchParams: Promise<{ new?: string; view?: string }>;
}) {
  if (!(await isAdminAuthenticated())) redirect("/admin");
  const { view, new: start } = await searchParams;
  if (view) {
    const db = getAdminSupabase();
    if (!diaryId.test(view) || !db) notFound();
    const { data: entry, error } = await db
      .from("diary_entries")
      .select(entryFields)
      .eq("id", view)
      .maybeSingle();
    if (error) throw new Error("无法读取日记");
    if (!entry) notFound();
    return (
      <section className="subpage">
        <nav className="subpage-top">
          <Link className="back-btn" href="/admin">
            ← 站长后台
          </Link>
          <Link className="back-btn" href="/admin/diary">
            管理日记 →
          </Link>
        </nav>
        <DiaryArticle entry={entry} />
      </section>
    );
  }
  return (
    <div className="diary-page">
      <DiaryManager startNew={start === "1"} />
    </div>
  );
}
