import Link from "next/link";
import { QuickNoteForm } from "@/components/QuickNoteForm";
import { getFragments, getSiteSettings } from "@/lib/data";
import { directory, getFeaturedDiary } from "@/lib/diary-server";
import type { DiaryListing, PublicDiary } from "@/lib/diary-types";
import { formatDateLabel } from "@/lib/supabase";

export const revalidate = 3600;

function getExcerpt(body: string, maxLen = 84): string {
  const first = body
    .trim()
    .split(/\n+/)
    .map((p) => p.trim())
    .find(Boolean);
  if (!first) return "";
  return first.length > maxLen ? `${first.slice(0, maxLen).trimEnd()}……` : first;
}

export default async function HomePage() {
  const [settings, featuredDiary, entries, fragments] = await Promise.all([
    getSiteSettings(),
    getFeaturedDiary().catch(() => null),
    directory().catch(() => [] as DiaryListing[]),
    getFragments().catch(() => []),
  ]);

  const todayDot = formatDateLabel(new Date().toISOString()); // YYYY.MM.DD (Beijing time)
  const todayYear = todayDot.slice(0, 4);
  const todayMmDdDot = todayDot.slice(5, 10); // MM.DD
  const todayMmDdDash = todayMmDdDot.replace(".", "-"); // MM-DD

  const pastDiaries = entries.filter(
    (e): e is PublicDiary =>
      e.mode === "public" &&
      e.date.slice(5, 10) === todayMmDdDash &&
      e.date.slice(0, 4) < todayYear,
  );
  const pastLockedCount = entries.filter(
    (e) =>
      e.mode === "locked" &&
      e.date.slice(5, 10) === todayMmDdDash &&
      e.date.slice(0, 4) < todayYear,
  ).length;
  const pastFragments = fragments
    .filter(
      (f) =>
        f.dateLabel.length >= 10 &&
        f.dateLabel.slice(5, 10) === todayMmDdDot &&
        f.dateLabel.slice(0, 4) < todayYear,
    )
    .slice(0, 3);
  const hasOnThisDay =
    pastDiaries.length > 0 || pastFragments.length > 0 || pastLockedCount > 0;

  return (
    <section className="view" aria-label="Wincy 个人主页">
      <header className="header">
        <picture>
          <source srcSet="/avatar.webp" type="image/webp" />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            className="avatar"
            src="/avatar.png"
            alt={settings.name}
            width={375}
            height={534}
            fetchPriority="high"
            decoding="async"
          />
        </picture>
        <div className="identity">
          <h1 className="site-name">{settings.name}</h1>
          <div className="meta-line">
            <p className="bio">{settings.bio}</p>
            <p className="location">{settings.location}</p>
          </div>
        </div>
      </header>

      <hr className="divider" />

      <div className="main-grid">
        <div className="left-col">
          <section aria-labelledby="heading-now">
            <h2 id="heading-now" className="section-label">
              此刻 / Now
            </h2>
            <div className="now-list">
              {settings.nowLines.map((line, idx) => (
                <p key={idx}>{line}</p>
              ))}
            </div>
          </section>

          {(featuredDiary || hasOnThisDay) && (
            <aside className="home-footnotes" aria-label="延伸阅读">
              {featuredDiary && (
                <div className="footnote-row">
                  <span className="footnote-label">日记精选</span>
                  <Link className="footnote-link" href={`/diary/${featuredDiary.id}`}>
                    <span className="footnote-title">{featuredDiary.title || "无题"}</span>
                    <span className="footnote-meta">
                      {featuredDiary.date.replaceAll("-", ".")}
                    </span>
                    <span className="arrow" aria-hidden="true">
                      →
                    </span>
                  </Link>
                </div>
              )}

              <div className={hasOnThisDay ? "footnote-row" : "footnote-row otd-block-empty"}>
                <span className="footnote-label">往年今日 · {todayMmDdDot}</span>
                {hasOnThisDay ? (
                  <ul className="otd-list">
                    {pastDiaries.slice(0, 2).map((item) => (
                      <li key={item.id} className="otd-item">
                        <Link className="footnote-link" href={`/diary/${item.id}`}>
                          <span className="footnote-title">
                            {item.title || getExcerpt(item.body, 32)}
                          </span>
                          <span className="footnote-meta">{item.date.slice(0, 4)}</span>
                        </Link>
                      </li>
                    ))}
                    {pastFragments.slice(0, 2).map((item) => (
                      <li key={item.id} className="otd-item">
                        <Link className="footnote-link" href="/fragments">
                          <span className="footnote-title">
                            {getExcerpt(item.content, 36)}
                          </span>
                          <span className="footnote-meta">{item.dateLabel.slice(0, 4)}</span>
                        </Link>
                      </li>
                    ))}
                    {pastLockedCount > 0 && pastDiaries.length === 0 && (
                      <li className="otd-item">
                        <Link className="footnote-link" href="/diary">
                          <span className="footnote-muted">
                            这一天有 {pastLockedCount} 篇上锁的日记
                          </span>
                          <span className="arrow" aria-hidden="true">
                            →
                          </span>
                        </Link>
                      </li>
                    )}
                  </ul>
                ) : (
                  <p className="footnote-muted">往年今日未留下公开记录。</p>
                )}
              </div>
            </aside>
          )}
        </div>

        <section className="right-col" aria-labelledby="heading-index">
          <h2 id="heading-index" className="section-label">
            索引 / Index
          </h2>
          <ul className="index-list">
            <li className="index-item">
              <Link className="index-link" prefetch={true} href="/diary">
                <span>日记本</span>
                <span className="arrow" aria-hidden="true">→</span>
              </Link>
            </li>
            <li className="index-item">
              <Link className="index-link" prefetch={true} href="/fragments">
                <span>碎碎念归档</span>
                <span className="arrow" aria-hidden="true">
                  →
                </span>
              </Link>
            </li>
            <li className="index-item">
              <Link className="index-link" prefetch={true} href="/ask">
                <span>匿名提问箱</span>
                <span className="arrow" aria-hidden="true">
                  →
                </span>
              </Link>
            </li>
            <li className="index-item">
              <a
                className="index-link"
                href={settings.xUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                <span>{settings.xHandle}</span>
                <span className="arrow" aria-hidden="true">
                  →
                </span>
              </a>
            </li>
          </ul>

          <QuickNoteForm />
        </section>
      </div>
    </section>
  );
}
