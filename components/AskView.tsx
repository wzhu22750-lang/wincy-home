"use client";

import { Suspense, useMemo, useRef, useState } from "react";
import type { PublicQAItem, SiteSettings } from "@/lib/types";
import { AskForm } from "./AskForm";
import { DiaryCalendar } from "./DiaryCalendar";
import styles from "./DiaryDirectory.module.css";
import { ReplyContent } from "./ReplyContent";
import { SplitPageShell } from "./SplitPageShell";
import shell from "./SplitPageShell.module.css";
import { VisitorInbox } from "./VisitorInbox";

function extractDate(dateLabel: string): string {
  const m = dateLabel.match(/^(\d{4})[.\-/](\d{2})[.\-/](\d{2})/);
  return m ? `${m[1]}-${m[2]}-${m[3]}` : "";
}

export function AskView({
  qaList,
  today,
  settings,
}: {
  qaList: PublicQAItem[];
  today: string;
  settings: SiteSettings;
}) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const normalized = useMemo(
    () => qaList.map((item) => ({ ...item, date: extractDate(item.dateLabel) })),
    [qaList],
  );

  const [calendarMonth, setCalendarMonth] = useState(() => today.slice(0, 7));
  const [selectedDate, setSelectedDate] = useState<string>("");

  const filteredQA = useMemo(() => {
    if (!selectedDate) return qaList;
    return normalized.filter((item) => item.date === selectedDate);
  }, [qaList, normalized, selectedDate]);

  function scrollFeedToTop() {
    scrollRef.current?.scrollTo({ top: 0, behavior: "smooth" });
  }

  function handleSelectDate(date: string) {
    setSelectedDate((prev) => (prev === date ? "" : date));
    scrollFeedToTop();
  }

  function handleReset() {
    setSelectedDate("");
    setCalendarMonth(today.slice(0, 7));
    scrollFeedToTop();
  }

  const publicQAFallback = (
    <section aria-label="回信列表">
      <div className="ask-tabs">
        <div className="underline-tabs" data-ready="false">
          <span className="underline-tab is-active">
            公开回信{filteredQA.length > 0 ? ` (${filteredQA.length})` : ""}
          </span>
          <span className="underline-tab">私密回信 · 仅你可见</span>
        </div>
      </div>
      <ul className="qa-list">
        {filteredQA.length === 0 ? (
          <li className="admin-empty">还没有公开回信，欢迎留下第一条。</li>
        ) : (
          filteredQA.map((item) => (
            <li key={item.id} className="qa-item">
              <p className="qa-q">问：{item.question}</p>
              <ReplyContent answer={item.answer} />
              <span className="qa-meta">{item.dateLabel}</span>
            </li>
          ))
        )}
      </ul>
    </section>
  );

  const fixedTop = selectedDate ? (
    <div className={shell.filterRow}>
      <button
        type="button"
        className={styles.dateChip}
        onClick={() => setSelectedDate("")}
        aria-label="清除日期筛选"
      >
        <span>{selectedDate.replaceAll("-", ".")}</span>
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M6 6l12 12m0-12L6 18" />
        </svg>
      </button>
    </div>
  ) : undefined;

  const sidebarBottom = (
    <>
      <hr className={shell.sideDivider} />

      <p className={shell.sideMuted}>已公开 {qaList.length} 封回信</p>

      <div className={shell.desktopOnly}>
        <hr className={shell.sideDivider} />

        <section className={shell.sideBlock} aria-labelledby="ask-compose-heading">
          <h2 id="ask-compose-heading" className={shell.sideLabel}>
            匿名提问 / Ask
          </h2>
          <div className={shell.sideAskForm}>
            <AskForm />
          </div>
        </section>
      </div>
    </>
  );

  const mobileAskDrawer = (
    <details className={shell.mobileAskDrawer}>
      <summary>写一封匿名来信</summary>
      <div className={shell.sideAskForm}>
        <AskForm />
      </div>
    </details>
  );

  return (
    <SplitPageShell
      activeNav="ask"
      subtitlePrefix="匿名提问箱 / Ask"
      settings={settings}
      ariaLabel="匿名提问箱"
      scrollRef={scrollRef}
      onCurrentNavClick={handleReset}
      fixedTop={fixedTop}
      hideSidebarTopOnMobile={true}
      mobileTopExtra={mobileAskDrawer}
      sidebarTop={
        <DiaryCalendar
          entries={normalized}
          today={today}
          month={calendarMonth}
          selectedDate={selectedDate}
          unitLabel="封回信"
          onChangeMonth={setCalendarMonth}
          onSelectDate={(date) => handleSelectDate(date)}
        />
      }
      sidebarBottom={sidebarBottom}
    >
      <Suspense fallback={publicQAFallback}>
        <VisitorInbox publicQA={filteredQA} />
      </Suspense>
    </SplitPageShell>
  );
}
