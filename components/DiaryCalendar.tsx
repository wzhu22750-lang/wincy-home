"use client";

import { useMemo, useRef } from "react";
import { Magnetic } from "./Magnetic";
import styles from "./DiaryDirectory.module.css";

const icons = {
  left: "M14.5 6l-6 6 6 6",
  right: "M9.5 6l6 6-6 6",
  down: "M6 9.5l6 6 6-6",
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

function formatMonthLabel(ym: string) {
  return `${ym.slice(0, 4)} 年 ${Number(ym.slice(5, 7))} 月`;
}

function shiftMonth(ym: string, delta: number) {
  const [y, m] = ym.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

function dayOfWeek(date: string) {
  return new Date(`${date}T12:00:00Z`).getUTCDay();
}

export interface CalendarEntry {
  date: string;
  mode?: string;
}

interface DiaryCalendarProps<T extends CalendarEntry> {
  entries: T[];
  today: string;
  month: string;
  selectedDate: string;
  unitLabel?: string;
  onChangeMonth: (nextMonth: string) => void;
  onSelectDate: (date: string, list: T[]) => void;
}

export function DiaryCalendar<T extends CalendarEntry>({
  entries,
  today,
  month,
  selectedDate,
  unitLabel = "篇日记",
  onChangeMonth,
  onSelectDate,
}: DiaryCalendarProps<T>) {
  const selectableMonths = useMemo(() => {
    const set = new Set<string>([today.slice(0, 7), month]);
    for (const entry of entries) {
      if (entry.date.length >= 7) set.add(entry.date.slice(0, 7));
    }
    return [...set].sort((a, b) => b.localeCompare(a));
  }, [entries, today, month]);

  const monthEntriesByDate = useMemo(() => {
    const map = new Map<string, T[]>();
    for (const entry of entries) {
      if (entry.date.startsWith(month)) {
        const list = map.get(entry.date) ?? [];
        list.push(entry);
        map.set(entry.date, list);
      }
    }
    return map;
  }, [entries, month]);

  const prevMonthRef = useRef(month);
  const slideDirRef = useRef<"prev" | "next" | null>(null);
  if (prevMonthRef.current !== month) {
    slideDirRef.current = month > prevMonthRef.current ? "next" : "prev";
    prevMonthRef.current = month;
  }
  const slideDir = slideDirRef.current;

  const [calYear, calMonthNum] = month.split("-").map(Number);
  const daysInMonth = new Date(Date.UTC(calYear, calMonthNum, 0)).getUTCDate();
  const firstDayOffset = (dayOfWeek(`${month}-01`) + 6) % 7;

  return (
    <section className={styles.calendarSection} aria-label="月历">
      <div className={styles.calendarHead}>
        <div className={styles.monthSelector}>
          <select
            aria-label="选择月份"
            value={month}
            onChange={(e) => onChangeMonth(e.target.value)}
          >
            {selectableMonths.map((ym) => (
              <option key={ym} value={ym}>
                {formatMonthLabel(ym)}
              </option>
            ))}
          </select>
          <span className={styles.monthChevron} aria-hidden="true">
            <Icon name="down" />
          </span>
        </div>
        <div className={styles.monthNav}>
          <Magnetic strength={4}>
            <button
              type="button"
              className={styles.monthBtn}
              aria-label="上个月"
              onClick={() => onChangeMonth(shiftMonth(month, -1))}
            >
              <Icon name="left" />
            </button>
          </Magnetic>
          <Magnetic strength={4}>
            <button
              type="button"
              className={styles.monthBtn}
              aria-label="下个月"
              onClick={() => onChangeMonth(shiftMonth(month, 1))}
            >
              <Icon name="right" />
            </button>
          </Magnetic>
        </div>
      </div>

      <div
        key={month}
        className={cls(
          styles.calendarGrid,
          slideDir === "next" && styles.calendarSlideNext,
          slideDir === "prev" && styles.calendarSlidePrev,
        )}
      >
        {["一", "二", "三", "四", "五", "六", "日"].map((wd) => (
          <span key={wd} className={styles.weekday}>
            {wd}
          </span>
        ))}
        {Array.from({ length: daysInMonth }, (_, i) => {
          const dayNum = i + 1;
          const dateStr = `${month}-${String(dayNum).padStart(2, "0")}`;
          const dayList = monthEntriesByDate.get(dateStr) ?? [];
          const hasEntry = dayList.length > 0;
          const isLockedOnly =
            hasEntry && dayList.every((e) => e.mode === "locked");
          const isToday = dateStr === today;
          const isSelected = dateStr === selectedDate;
          const isFilled = isSelected || (!selectedDate && isToday);

          return (
            <button
              key={dateStr}
              type="button"
              className={cls(
                styles.dayCell,
                hasEntry && styles.dayHasEntry,
                isLockedOnly && styles.dayLockedOnly,
                isFilled && styles.dayFilled,
                isToday && !isFilled && styles.dayTodayOutline,
              )}
              disabled={!hasEntry}
              style={i === 0 ? { gridColumnStart: firstDayOffset + 1 } : undefined}
              aria-label={
                hasEntry ? `${dateStr}，${dayList.length} ${unitLabel}` : dateStr
              }
              aria-current={isToday ? "date" : undefined}
              aria-pressed={isSelected || undefined}
              onClick={() => onSelectDate(dateStr, dayList)}
            >
              <span className={styles.dayNumber}>{dayNum}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
