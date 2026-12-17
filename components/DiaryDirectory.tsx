"use client";

import Link from "next/link";
import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { setEntrySource, trackEvent } from "@/lib/analytics-client";
import { captureDiaryTitleRect, consumeArticleExitRect } from "@/lib/diary-morph";
import type { DiaryListing, PublicDiary } from "@/lib/diary-types";
import type { SiteSettings } from "@/lib/types";
import { DiaryCalendar } from "./DiaryCalendar";
import { DiaryLink } from "./DiaryLink";
import { GlidingTabNav } from "./GlidingTabNav";
import { Magnetic } from "./Magnetic";
import { QuickNoteForm } from "./QuickNoteForm";
import { SlidingCount } from "./SlidingCount";
import { SplitPageShell } from "./SplitPageShell";
import shell from "./SplitPageShell.module.css";
import styles from "./DiaryDirectory.module.css";

const icons = {
  lock: "M6 10h12a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1Zm2 0V7a4 4 0 1 1 8 0v3m-4 4v3",
  unlock: "M6 10h12a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1Zm2 0V7a4 4 0 0 1 7.6-1.7M12 14v3",
  close: "M6 6l12 12m0-12L6 18",
  cal: "M4 6h16v14H4zM4 10h16M8 3v4m8-4v4",
};

function Icon({ name }: { name: keyof typeof icons }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={icons[name]} />
    </svg>
  );
}

const cls = (...names: (string | false | undefined)[]) =>
  names.filter(Boolean).join(" ");

const MOBILE_PAGE_SIZE = 10;

function getPageItems(current: number, total: number): Array<number | "ellipsis"> {
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }
  const items: Array<number | "ellipsis"> = [1];
  const start = Math.max(2, current - 1);
  const end = Math.min(total - 1, current + 1);
  if (start > 2) items.push("ellipsis");
  for (let p = start; p <= end; p++) items.push(p);
  if (end < total - 1) items.push("ellipsis");
  items.push(total);
  return items;
}

function getPreviewParagraphs(body: string): string[] {
  const raw = body
    .trim()
    .split(/\n+/)
    .map((p) => p.trim())
    .filter(Boolean);
  if (raw.length === 0) return [];
  return raw.slice(0, 2).map((paragraph, index) => {
    const limit = index === 0 ? 110 : 120;
    if (paragraph.length > limit) {
      return `${paragraph.slice(0, limit).trimEnd()}……`;
    }
    return paragraph;
  });
}

function PublicEntryCard({
  entry,
  directoryActive,
}: {
  entry: PublicDiary;
  directoryActive: boolean;
}) {
  const titleRef = useRef<HTMLHeadingElement>(null);

  useLayoutEffect(() => {
    if (!directoryActive) return;
    const prev = consumeArticleExitRect(entry.id);
    if (!prev || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const h2 = titleRef.current;
    if (!h2) return;
    const next = h2.getBoundingClientRect();
    if (next.width <= 0 || next.height <= 0) return;
    const dx = prev.left - next.left;
    const dy = prev.top - next.top;
    const scale = Math.max(0.7, Math.min(1.5, prev.height / next.height));
    h2.style.transformOrigin = "0 0";
    h2.style.willChange = "transform";
    const anim = h2.animate(
      [
        { transform: `translate3d(${dx}px, ${dy}px, 0) scale(${scale})` },
        { transform: "translate3d(0, 0, 0) scale(1)" },
      ],
      { duration: 480, easing: "cubic-bezier(0.16, 1, 0.3, 1)" },
    );
    anim.onfinish = () => {
      h2.style.willChange = "";
    };
  }, [directoryActive, entry.id]);

  const meta = [
    entry.date.replaceAll("-", "."),
    entry.place?.trim(),
    entry.weather?.trim(),
  ]
    .filter(Boolean)
    .join(" · ");
  const paragraphs = getPreviewParagraphs(entry.body);

  return (
    <article className={styles.entry}>
      <div
        onPointerDown={() => {
          setEntrySource("directory");
          captureDiaryTitleRect(entry.id, titleRef.current);
        }}
      >
        <DiaryLink className={styles.entryLink} href={`/diary/${entry.id}`}>
          <div className={styles.entryMeta}>{meta}</div>
          <h2 ref={titleRef} className={styles.entryTitle}>
            {entry.title || "无题"}
          </h2>
          {paragraphs.length > 0 && (
            <div className={styles.entryExcerpt}>
              {paragraphs.map((text, idx) => (
                <p key={idx}>{text}</p>
              ))}
            </div>
          )}
        </DiaryLink>
      </div>
    </article>
  );
}

function LockedEntryCard({
  date,
  onRequestUnlock,
}: {
  date: string;
  onRequestUnlock: () => void;
}) {
  return (
    <article className={cls(styles.entry, styles.entryLocked)}>
      <button
        type="button"
        className={styles.lockedTrigger}
        onClick={onRequestUnlock}
      >
        <div className={styles.entryMeta}>{date.replaceAll("-", ".")}</div>
        <div className={styles.lockedRow}>
          <Icon name="lock" />
          <span>这一页需要密码才能翻开。</span>
        </div>
      </button>
    </article>
  );
}

interface DirectoryProps {
  entries: DiaryListing[];
  today: string;
  admin: boolean;
  active?: boolean;
  unlocked: boolean;
  onUnlocked: () => Promise<void>;
  onLock: () => Promise<void>;
  settings: SiteSettings;
}

export function DiaryDirectory({
  entries,
  today,
  admin,
  active = true,
  unlocked,
  onUnlocked,
  onLock,
  settings,
}: DirectoryProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const passwordInputRef = useRef<HTMLInputElement>(null);

  const lockedCount = useMemo(
    () => entries.filter((e) => e.mode === "locked").length,
    [entries],
  );
  const [unlockOpen, setUnlockOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [unlockError, setUnlockError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  function openUnlockPrompt() {
    setUnlockOpen(true);
    setUnlockError("");
    scrollFeedToTop();
    window.setTimeout(() => passwordInputRef.current?.focus(), 40);
  }

  async function handleUnlockSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!password.trim() || submitting) return;
    setSubmitting(true);
    setUnlockError("");
    try {
      const res = await fetch("/api/diary/unlock", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: password.trim() }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        trackEvent({ eventType: "unlock_fail", path: "/diary" });
        setUnlockError(data.error || "密码不正确。");
        return;
      }
      trackEvent({ eventType: "unlock_ok", path: "/diary" });
      setPassword("");
      setUnlockOpen(false);
      await onUnlocked();
    } catch {
      setUnlockError("网络异常，请稍后再试。");
    } finally {
      setSubmitting(false);
    }
  }

  const yearArchives = useMemo(() => {
    const counts = new Map<string, number>();
    for (const entry of entries) {
      const y = entry.date.slice(0, 4);
      counts.set(y, (counts.get(y) ?? 0) + 1);
    }
    return [...counts.entries()].sort((a, b) => b[0].localeCompare(a[0]));
  }, [entries]);

  const years = useMemo(() => yearArchives.map(([y]) => y), [yearArchives]);

  const [calendarMonth, setCalendarMonth] = useState(() => today.slice(0, 7));
  const [selectedYear, setSelectedYear] = useState<string>(() => years[0] ?? "all");
  const [selectedDate, setSelectedDate] = useState<string>("");
  const [isMobile, setIsMobile] = useState(false);
  const [page, setPage] = useState(1);
  const [pageDir, setPageDir] = useState<"next" | "prev" | null>(null);

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 720px)");
    const sync = () => setIsMobile(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    const paramMonth = new URLSearchParams(window.location.search).get("month");
    if (paramMonth && /^\d{4}-\d{2}$/.test(paramMonth)) {
      setCalendarMonth(paramMonth);
      const y = paramMonth.slice(0, 4);
      if (years.includes(y)) setSelectedYear(y);
    }
  }, [years]);

  const filteredEntries = useMemo(() => {
    if (selectedDate) {
      return entries.filter((e) => e.date === selectedDate);
    }
    if (selectedYear === "all" || !years.includes(selectedYear)) {
      return entries;
    }
    return entries.filter((e) => e.date.startsWith(selectedYear));
  }, [entries, selectedDate, selectedYear, years]);

  const totalPages = isMobile
    ? Math.max(1, Math.ceil(filteredEntries.length / MOBILE_PAGE_SIZE))
    : 1;
  const safePage = Math.min(page, totalPages);
  const visibleEntries = useMemo(() => {
    if (!isMobile) return filteredEntries;
    return filteredEntries.slice(
      (safePage - 1) * MOBILE_PAGE_SIZE,
      safePage * MOBILE_PAGE_SIZE,
    );
  }, [filteredEntries, isMobile, safePage]);
  const pageItems = useMemo(
    () => getPageItems(safePage, totalPages),
    [safePage, totalPages],
  );

  function scrollFeedToTop() {
    scrollRef.current?.scrollTo({ top: 0, behavior: "smooth" });
    if (typeof window !== "undefined" && window.innerWidth <= 720) {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }

  function handleSelectYear(year: string) {
    setSelectedDate("");
    setSelectedYear(year);
    setPage(1);
    if (year !== "all" && !calendarMonth.startsWith(year)) {
      const latestInYear = entries.find((e) => e.date.startsWith(year));
      if (latestInYear) {
        setCalendarMonth(latestInYear.date.slice(0, 7));
      }
    }
    scrollFeedToTop();
  }

  function handleSelectDate(date: string) {
    setSelectedDate((prev) => (prev === date ? "" : date));
    setPage(1);
    scrollFeedToTop();
  }

  function handleResetToDiaryHome() {
    setSelectedDate("");
    setSelectedYear(years[0] ?? "all");
    setPage(1);
    setCalendarMonth(today.slice(0, 7));
    scrollFeedToTop();
  }

  function handlePageChange(nextPage: number) {
    if (nextPage < 1 || nextPage > totalPages || nextPage === safePage) return;
    setPageDir(nextPage > safePage ? "next" : "prev");
    setPage(nextPage);
    scrollFeedToTop();
  }

  const fixedTop = (
    <div className={shell.filterRow}>
      <GlidingTabNav
        activeKey={selectedDate ? "" : selectedYear}
        className={shell.yearTabs}
        ariaLabel="按年份筛选"
      >
        {years.map((year) => {
          const active = !selectedDate && selectedYear === year;
          return (
            <Fragment key={year}>
              <button
                type="button"
                className={cls(shell.yearTab, active && shell.yearTabActive)}
                aria-pressed={active}
                onClick={() => handleSelectYear(year)}
              >
                {year}
              </button>
              <span className={shell.yearDot} aria-hidden="true">
                ·
              </span>
            </Fragment>
          );
        })}
        <button
          type="button"
          className={cls(
            shell.yearTab,
            !selectedDate &&
              (selectedYear === "all" || years.length === 0) &&
              shell.yearTabActive,
          )}
          aria-pressed={!selectedDate && (selectedYear === "all" || years.length === 0)}
          onClick={() => handleSelectYear("all")}
        >
          全部
        </button>
      </GlidingTabNav>

      <div className={styles.filterRight}>
        {selectedDate && (
          <button
            type="button"
            className={styles.dateChip}
            onClick={() => {
              setSelectedDate("");
              setPage(1);
            }}
            aria-label="清除日期筛选"
          >
            <span>{selectedDate.replaceAll("-", ".")}</span>
            <Icon name="close" />
          </button>
        )}
        {unlocked ? (
          <Magnetic strength={4}>
            <button
              type="button"
              className={styles.unlockChip}
              onClick={() => {
                void onLock();
              }}
            >
              <Icon name="unlock" />
              <span>上锁</span>
            </button>
          </Magnetic>
        ) : lockedCount > 0 ? (
          <Magnetic strength={4}>
            <button
              type="button"
              className={cls(styles.unlockChip, unlockOpen && styles.unlockChipActive)}
              aria-expanded={unlockOpen}
              onClick={() => {
                if (unlockOpen) setUnlockOpen(false);
                else openUnlockPrompt();
              }}
            >
              <Icon name="lock" />
              <span>密码</span>
            </button>
          </Magnetic>
        ) : null}
      </div>
    </div>
  );

  const sidebarBottom = (
    <>
      <hr className={shell.sideDivider} />

      <section className={shell.sideBlock} aria-labelledby="diary-archive-heading">
        <h2 id="diary-archive-heading" className={shell.sideLabel}>
          归档 / Archives
        </h2>
        {yearArchives.length === 0 ? (
          <p className={shell.sideMuted}>暂无归档</p>
        ) : (
          <ul className={shell.sideList}>
            {yearArchives.map(([year, count]) => {
              const active = !selectedDate && selectedYear === year;
              return (
                <li key={year}>
                  <button
                    type="button"
                    className={cls(shell.sideLink, active && shell.archiveActive)}
                    onClick={() => handleSelectYear(year)}
                  >
                    <span>{year}</span>
                    <span className={shell.archiveRight}>
                      <span className={shell.archiveCount}>({count})</span>
                      <span className={shell.sideArrow} aria-hidden="true">
                        →
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <hr className={shell.sideDivider} />

      <p className={shell.sideMuted}>
        共记录了 <SlidingCount value={entries.length} /> 篇日记
      </p>

      <hr className={shell.sideDivider} />

      <div className={shell.sideQuickNote}>
        <QuickNoteForm />
      </div>
    </>
  );

  return (
    <SplitPageShell
      activeNav="diary"
      subtitlePrefix="日记本 / Diary"
      settings={settings}
      ariaLabel="日记本"
      scrollRef={scrollRef}
      onCurrentNavClick={handleResetToDiaryHome}
      topRight={
        admin ? (
          <>
            <Link href="/admin/diary">管理</Link>
            <Link href="/admin/diary?new=1">写日记</Link>
          </>
        ) : undefined
      }
      fixedTop={fixedTop}
      hideSidebarTopOnMobile={true}
      sidebarTop={
        <DiaryCalendar
          entries={entries}
          today={today}
          month={calendarMonth}
          selectedDate={selectedDate}
          onChangeMonth={setCalendarMonth}
          onSelectDate={(date) => handleSelectDate(date)}
        />
      }
      sidebarBottom={sidebarBottom}
    >
      <section className={styles.feed} aria-label="日记列表">
        {!unlocked && unlockOpen && (
          <form
            className={styles.unlockBox}
            onSubmit={handleUnlockSubmit}
            onKeyDown={(e) => {
              if (e.key === "Escape") setUnlockOpen(false);
            }}
          >
            <div className={styles.unlockHead}>
              <span className={styles.unlockTitle}>
                输入密码，解锁其余 {lockedCount} 篇日记
              </span>
              <button
                type="button"
                className={styles.unlockClose}
                aria-label="关闭密码框"
                onClick={() => setUnlockOpen(false)}
              >
                <Icon name="close" />
              </button>
            </div>
            <div className={styles.unlockFormRow}>
              <input
                ref={passwordInputRef}
                type="password"
                inputMode="numeric"
                autoComplete="off"
                className={styles.unlockInput}
                placeholder="请输入日记本密码"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={submitting}
              />
              <button
                type="submit"
                className={styles.unlockSubmit}
                disabled={submitting || !password.trim()}
              >
                {submitting ? "验证中…" : "解锁"}
              </button>
            </div>
            {unlockError && (
              <p className={styles.unlockError} role="alert">
                {unlockError}
              </p>
            )}
          </form>
        )}
        <div
          key={`${selectedYear}-${selectedDate}-${safePage}`}
          className={cls(
            styles.feed,
            pageDir === "next" && "page-slide-next",
            pageDir === "prev" && "page-slide-prev",
          )}
        >
          {visibleEntries.length === 0 ? (
            <p className={styles.empty}>还没有留下日记。</p>
          ) : (
            visibleEntries.map((entry, idx) =>
              entry.mode === "locked" ? (
                <LockedEntryCard
                  key={`locked-${entry.date}-${idx}`}
                  date={entry.date}
                  onRequestUnlock={openUnlockPrompt}
                />
              ) : (
                <PublicEntryCard
                  key={entry.id}
                  entry={entry}
                  directoryActive={active}
                />
              ),
            )
          )}
        </div>
        {isMobile && totalPages > 1 && (
          <nav className="fragment-pager" aria-label="日记分页">
            <button
              type="button"
              className="pager-btn"
              disabled={safePage <= 1}
              onClick={() => handlePageChange(safePage - 1)}
              aria-label="上一页"
            >
              ←
            </button>
            <div className="pager-numbers">
              {pageItems.map((item, idx) =>
                item === "ellipsis" ? (
                  <span key={`e-${idx}`} className="pager-ellipsis" aria-hidden="true">
                    …
                  </span>
                ) : (
                  <button
                    key={item}
                    type="button"
                    className={item === safePage ? "pager-num is-active" : "pager-num"}
                    aria-current={item === safePage ? "page" : undefined}
                    onClick={() => handlePageChange(item)}
                  >
                    {item}
                  </button>
                ),
              )}
            </div>
            <button
              type="button"
              className="pager-btn"
              disabled={safePage >= totalPages}
              onClick={() => handlePageChange(safePage + 1)}
              aria-label="下一页"
            >
              →
            </button>
          </nav>
        )}
      </section>
    </SplitPageShell>
  );
}
