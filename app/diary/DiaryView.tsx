import Link from "next/link";
import { notFound } from "next/navigation";
import { DiaryBook } from "@/components/DiaryBook";
import { getSiteSettings } from "@/lib/data";
import { isDiaryUnlocked } from "@/lib/diary-auth";
import { directory, unlockedDirectory } from "@/lib/diary-server";
import { formatDateLabel } from "@/lib/supabase";

export async function DiaryView({ id }: { id?: string }) {
  const unlocked = await isDiaryUnlocked();
  const [entries, settings] = await Promise.all([
    (unlocked ? unlockedDirectory() : directory()).catch(() => null),
    getSiteSettings(),
  ]);
  if (!entries)
    return (
      <section className="subpage">
        <Link className="back-btn" href="/">
          ← 主页
        </Link>
        <h1 className="subpage-title">日记本</h1>
        <p role="status">日记暂时无法读取，请稍后再试。</p>
      </section>
    );
  if (id && !entries.some((e) => e.mode === "public" && e.id === id.toLowerCase())) {
    notFound();
  }
  const today = formatDateLabel(new Date().toISOString()).replaceAll(".", "-");
  return (
    <DiaryBook
      initial={entries}
      initialUnlocked={unlocked}
      today={today}
      settings={settings}
    />
  );
}
