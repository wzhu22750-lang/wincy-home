import Link from "next/link";
import { DiaryDirectory } from "@/components/DiaryDirectory";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import { directory } from "@/lib/diary-server";
import { formatDateLabel } from "@/lib/supabase";

export const dynamic = "force-dynamic";
export const metadata = { title: "日记本 · Wincy" };

export default async function DiaryPage() {
  const [entries, admin] = await Promise.all([
    directory().catch(() => null),
    isAdminAuthenticated(),
  ]);
  if (!entries)
    return (
      <section className="subpage">
        <Link className="back-btn" href="/">
          ← 主页
        </Link>
        <h1 className="subpage-title">日记本</h1>
        <p role="status">日记暂时无法读取，请稍后再试。</p>
        {admin && <Link href="/admin/diary">检查日记管理</Link>}
      </section>
    );
  const today = formatDateLabel(new Date().toISOString()).replaceAll(".", "-");
  return (
    <div className="diary-page diary-index">
      <DiaryDirectory entries={entries} admin={admin} today={today} />
    </div>
  );
}
