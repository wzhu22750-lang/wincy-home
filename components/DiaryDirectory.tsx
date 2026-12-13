"use client";

import Link from "next/link";
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import type { DiaryListing, PublicDiary } from "@/lib/diary-types";
import type { SiteSettings } from "@/lib/types";
import { DiaryCalendar } from "./DiaryCalendar";
import { DiaryLink } from "./DiaryLink";
import { QuickNoteForm } from "./QuickNoteForm";
import { SplitPageShell } from "./SplitPageShell";
import shell from "./SplitPageShell.module.css";
import styles from "./DiaryDirectory.module.css";

const icons = {
  lock: "M6 10h12a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1Zm2 0V7a4 4 0 1 1 8 0v3m-4 4v3",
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

function PublicEntryCard({ entry }: { entry: PublicDiary }) {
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
      <DiaryLink className={styles.entryLink} href={`/diary/${entry.id}`}>
        <div className={styles.entryMeta}>{meta}</div>
        <h2 className={styles.entryTitle}>{entry.title || "无题"}</h2>
        {paragraphs.length > 0 && (
          <div className={styles.entryExcerpt}>
            {paragraphs.map((text, idx) => (
              <p key={idx}>{text}</p>
            ))}
          </div>
        )}
      </DiaryLink>
    </article>
  );
}

function LockedEntryCard({ date }: { date: string }) {
  return (
    <article className={cls(styles.entry, styles.entryLocked)}>
      <div className={styles.entryMeta}>{date.replaceAll("-", ".")}</div>
      <div className={styles.lockedRow}>
        <Icon name="lock" />
        <span>这一页只写给自己。</span>
      </div>
    </article>
  );
}

interface DirectoryProps {
  entries: DiaryListing[];
  today: string;
  admin: boolean;
  settings: SiteSettings;
}

export function DiaryDirectory({
  entries,
  today,
  admin,
  settings,
}: DirectoryProps) {
  const scrollRef = useRef<HTMLDivElement>(null);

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
  const [mobileCalOpen, setMobileCalOpen] = useState(false);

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

  function scrollFeedToTop() {
    scrollRef.current?.scrollTo({ top: 0, behavior: "smooth" });
  }

  function handleSelectYear(year: string) {
    setSelectedDate("");
    setSelectedYear(year);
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
    scrollFeedToTop();
  }

  function handleResetToDiaryHome() {
    setSelectedDate("");
    setSelectedYear(years[0] ?? "all");
    setCalendarMonth(today.slice(0, 7));
    scrollFeedToTop();
  }

  const fixedTop = (
    <div className={shell.filterRow}>
      <nav className={shell.yearTabs} aria-label="按年份筛选">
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
      </nav>

      <div className={styles.filterRight}>
        {selectedDate && (
          <button
            type="button"
            className={styles.dateChip}
            onClick={() => setSelectedDate("")}
            aria-label="清除日期筛选"
          >
            <span>{selectedDate.replaceAll("-", ".")}</span>
            <Icon name="close" />
          </button>
        )}
        <button
          type="button"
          className={cls(styles.mobileCalToggle, mobileCalOpen && styles.mobileCalToggleOpen)}
          aria-expanded={mobileCalOpen}
          onClick={() => setMobileCalOpen((v) => !v)}
        >
          <Icon name="cal" />
          <span>{mobileCalOpen ? "收起" : "月历"}</span>
        </button>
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

      <p className={shell.sideMuted}>共记录了 {entries.length} 篇日记</p>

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
      mobileTopExtra={
        mobileCalOpen ? (
          <div className={styles.mobileCalBox}>
            <DiaryCalendar
              entries={entries}
              today={today}
              month={calendarMonth}
              selectedDate={selectedDate}
              onChangeMonth={setCalendarMonth}
              onSelectDate={(date) => {
                handleSelectDate(date);
                setMobileCalOpen(false);
              }}
            />
          </div>
        ) : undefined
      }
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
        {filteredEntries.length === 0 ? (
          <p className={styles.empty}>还没有留下日记。</p>
        ) : (
          filteredEntries.map((entry, idx) =>
            entry.mode === "locked" ? (
              <LockedEntryCard
                key={`locked-${entry.date}-${idx}`}
                date={entry.date}
              />
            ) : (
              <PublicEntryCard key={entry.id} entry={entry} />
            ),
          )
        )}
      </section>
    </SplitPageShell>
  );
}
