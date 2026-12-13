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

          {featuredDiary && (
            <section className="home-subblock" aria-labelledby="heading-featured">
              <h2 id="heading-featured" className="section-label">
                日记精选 / Featured
              </h2>
              <Link className="featured-card" href={`/diary/${featuredDiary.id}`}>
                <div className="featured-head">
                  <span className="featured-date">
                    {featuredDiary.date.replaceAll("-", ".")}
                  </span>
                  <span className="arrow" aria-hidden="true">
                    →
                  </span>
                </div>
                <h3 className="featured-title">{featuredDiary.title || "无题"}</h3>
                {getExcerpt(featuredDiary.body) && (
                  <p className="featured-excerpt">{getExcerpt(featuredDiary.body)}</p>
                )}
              </Link>
            </section>
          )}

          <section
            className={hasOnThisDay ? "home-subblock" : "home-subblock otd-block-empty"}
            aria-labelledby="heading-otd"
          >
            <h2 id="heading-otd" className="section-label">
              往年今日 / {todayMmDdDot}
            </h2>
            {hasOnThisDay ? (
              <ul className="otd-list">
                {pastDiaries.map((item) => (
                  <li key={item.id} className="otd-item">
                    <Link className="otd-link" href={`/diary/${item.id}`}>
                      <span className="otd-year">{item.date.slice(0, 4)} · 日记</span>
                      <span className="otd-text">{item.title || getExcerpt(item.body, 40)}</span>
                    </Link>
                  </li>
                ))}
                {pastFragments.map((item) => (
                  <li key={item.id} className="otd-item">
                    <Link className="otd-link" href="/fragments">
                      <span className="otd-year">{item.dateLabel.slice(0, 4)} · 碎碎念</span>
                      <span className="otd-text">{getExcerpt(item.content, 56)}</span>
                    </Link>
                  </li>
                ))}
                {pastLockedCount > 0 && pastDiaries.length === 0 && (
                  <li className="otd-item">
                    <Link className="otd-link" href="/diary">
                      <span className="otd-year">往年今日</span>
                      <span className="otd-text otd-muted">
                        这一天有 {pastLockedCount} 篇上锁的日记 →
                      </span>
                    </Link>
                  </li>
                )}
              </ul>
            ) : (
              <p className="otd-empty">往年的今天没有留下公开记录。</p>
            )}
          </section>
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
