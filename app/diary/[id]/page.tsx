import Link from "next/link";
import { notFound } from "next/navigation";
import { AskForm } from "@/components/AskForm";
import { DiaryArticle } from "@/components/DiaryArticle";
import styles from "@/components/DiaryArticle.module.css";
import { getAdminSupabase } from "@/lib/admin-auth";
import { diaryId, entryFields, publicIds } from "@/lib/diary-server";

export const dynamic = "force-dynamic";
export const metadata = { title: "日记 · Wincy" };

export default async function DiaryDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!diaryId.test(id)) notFound();
  const db = getAdminSupabase();
  if (!db) notFound();
  const { data: entry, error } = await db
    .from("diary_entries")
    .select(entryFields)
    .eq("id", id)
    .eq("mode", "public")
    .maybeSingle();
  if (error) throw new Error("日记暂时无法读取");
  if (!entry) notFound();
  const ids = await publicIds();
  const i = ids.indexOf(entry.id);
  if (i < 0) notFound();
  const other = ids.filter((x) => x !== entry.id);
  const random = other[Math.floor(Math.random() * other.length)];
  const back = "/diary?month=" + entry.date.slice(0, 7);
  return (
    <div className="diary-page">
      <div className={styles.reader}>
        <nav className={styles.nav}>
          <Link href={back} prefetch={false}>
            ← 日记本
          </Link>
          {random && (
            <Link href={"/diary/" + random} prefetch={false}>
              随便翻一页
            </Link>
          )}
        </nav>
        <DiaryArticle entry={entry} />
        <div className={styles.bottom}>
          <details className={styles.letter}>
            <summary>给这一天的我，写一封回信</summary>
            <AskForm diaryId={entry.id} />
          </details>
          <nav className={styles.pager}>
            {ids[i + 1] ? (
              <Link prefetch={false} href={"/diary/" + ids[i + 1]}>
                ← 上一篇
              </Link>
            ) : (
              <span />
            )}
            <Link href={back} prefetch={false}>
              回到目录
            </Link>
            {ids[i - 1] ? (
              <Link prefetch={false} href={"/diary/" + ids[i - 1]}>
                下一篇 →
              </Link>
            ) : (
              <span />
            )}
          </nav>
        </div>
      </div>
    </div>
  );
}
