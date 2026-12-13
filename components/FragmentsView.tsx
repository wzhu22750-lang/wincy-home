"use client";

import { Fragment, useMemo, useRef, useState } from "react";
import type { FragmentItem, SiteSettings } from "@/lib/types";
import { DiaryCalendar } from "./DiaryCalendar";
import styles from "./DiaryDirectory.module.css";
import { QuickNoteForm } from "./QuickNoteForm";
import { SplitPageShell } from "./SplitPageShell";
import shell from "./SplitPageShell.module.css";

const icons = {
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

function extractDate(item: FragmentItem): string {
  const m = item.dateLabel.match(/^(\d{4})[.\-/](\d{2})[.\-/](\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  const pub = item.publishedAt?.match(/^(\d{4}-\d{2}-\d{2})/)?.[1];
  return pub ?? "";
}

function extractYear(item: FragmentItem): string {
  const d = extractDate(item);
  return d ? d.slice(0, 4) : "其他";
}

const PAGE_SIZE = 10;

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

export function FragmentsView({
  fragments,
  today,
  settings,
}: {
  fragments: FragmentItem[];
  today: string;
  settings: SiteSettings;
}) {
  const scrollRef = useRef<HTMLDivElement>(null);

  const normalized = useMemo(
    () => fragments.map((item) => ({ ...item, date: extractDate(item) })),
    [fragments],
  );

  const yearArchives = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of normalized) {
      const y = extractYear(item);
      counts.set(y, (counts.get(y) ?? 0) + 1);
    }
    return [...counts.entries()].sort((a, b) => b[0].localeCompare(a[0]));
  }, [normalized]);

  const years = useMemo(() => yearArchives.map(([y]) => y), [yearArchives]);
  const [calendarMonth, setCalendarMonth] = useState(() => today.slice(0, 7));
  const [selectedYear, setSelectedYear] = useState<string>("all");
  const [selectedDate, setSelectedDate] = useState<string>("");
  const [mobileCalOpen, setMobileCalOpen] = useState(false);
  const [page, setPage] = useState(1);

  const filtered = useMemo(() => {
    if (selectedDate) {
      return normalized.filter((item) => item.date === selectedDate);
    }
    if (selectedYear === "all") return normalized;
    return normalized.filter((item) => extractYear(item) === selectedYear);
  }, [normalized, selectedDate, selectedYear]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paged = useMemo(
    () => filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE),
    [filtered, safePage],
  );
  const pageItems = useMemo(() => getPageItems(safePage, totalPages), [safePage, totalPages]);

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
      const latestInYear = normalized.find((item) => item.date.startsWith(year));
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

  function handleResetHome() {
    setSelectedDate("");
    setSelectedYear("all");
    setPage(1);
    setCalendarMonth(today.slice(0, 7));
    scrollFeedToTop();
  }

  function handlePageChange(nextPage: number) {
    if (nextPage < 1 || nextPage > totalPages || nextPage === safePage) return;
    setPage(nextPage);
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
                className={
                  active ? `${shell.yearTab} ${shell.yearTabActive}` : shell.yearTab
                }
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
          className={
            !selectedDate && selectedYear === "all"
              ? `${shell.yearTab} ${shell.yearTabActive}`
              : shell.yearTab
          }
          aria-pressed={!selectedDate && selectedYear === "all"}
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
        <button
          type="button"
          className={
            mobileCalOpen
              ? `${styles.mobileCalToggle} ${styles.mobileCalToggleOpen}`
              : styles.mobileCalToggle
          }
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

      <section className={shell.sideBlock} aria-labelledby="fragments-archive-heading">
        <h2 id="fragments-archive-heading" className={shell.sideLabel}>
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
                    className={
                      active
                        ? `${shell.sideLink} ${shell.archiveActive}`
                        : shell.sideLink
                    }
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

      <p className={shell.sideMuted}>共记录了 {fragments.length} 条碎碎念</p>

      <hr className={shell.sideDivider} />

      <div className={shell.sideQuickNote}>
        <QuickNoteForm />
      </div>
    </>
  );

  return (
    <SplitPageShell
      activeNav="fragments"
      subtitlePrefix="碎碎念归档 / Fragments"
      settings={settings}
      ariaLabel="碎碎念归档"
      scrollRef={scrollRef}
      onCurrentNavClick={handleResetHome}
      fixedTop={fixedTop}
      hideSidebarTopOnMobile={true}
      mobileTopExtra={
        mobileCalOpen ? (
          <div className={styles.mobileCalBox}>
            <DiaryCalendar
              entries={normalized}
              today={today}
              month={calendarMonth}
              selectedDate={selectedDate}
              unitLabel="条碎碎念"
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
          entries={normalized}
          today={today}
          month={calendarMonth}
          selectedDate={selectedDate}
          unitLabel="条碎碎念"
          onChangeMonth={setCalendarMonth}
          onSelectDate={(date) => handleSelectDate(date)}
        />
      }
      sidebarBottom={sidebarBottom}
    >
      <ul className="fragment-list">
        {paged.length === 0 ? (
          <li className="admin-empty">暂时还没有记下碎碎念。</li>
        ) : (
          paged.map((item) => (
            <li key={item.id} className="fragment-item">
              <div className="fragment-head">
                <span className="fragment-date">
                  {item.dateLabel}
                  {item.tag ? ` · ${item.tag}` : ""}
                </span>
                {item.sourceUrl ? (
                  <a
                    className="fragment-source-link"
                    href={item.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    X ↗
                  </a>
                ) : null}
              </div>
              <p className="fragment-text">{item.content}</p>
            </li>
          ))
        )}
      </ul>

      {totalPages > 1 && (
        <nav className="fragment-pager" aria-label="碎碎念分页">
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
    </SplitPageShell>
  );
}
