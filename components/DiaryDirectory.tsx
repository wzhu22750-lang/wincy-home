"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { DiaryListing } from "@/lib/diary-types";
import { paintLake } from "./diary-lake";
import styles from "./DiaryDirectory.module.css";

const icons = {
  pen: "M4 20l4.5-1 12-12a2.8 2.8 0 0 0-4-4l-12 12L4 20zm10-14 4 4",
  lock: "M6 10h12a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1Zm2 0V7a4 4 0 1 1 8 0v3m-4 4v3",
  left: "M15 5l-7 7 7 7",
  right: "M9 5l7 7-7 7",
  down: "M5 9l7 7 7-7",
  arrow: "M2 12h19m-6-6 6 6-6 6",
  back: "M22 12H3m6-6-6 6 6 6",
  search: "M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0zm-2 5 6 6",
  random:
    "M3 6h2c6 0 8 12 14 12h2m-3-3 3 3-3 3M3 18h2c2 0 3.5-1.4 5-3.3M14 9c2-2.5 3-3 5-3h2m-3-3 3 3-3 3",
  cal: "M3 5h18v16H3zM3 10h18M8 3v4m8-4v4",
  close: "M5 5l14 14m0-14L5 19",
  clock: "M21 12a9 9 0 1 1-9-9 9 9 0 0 1 9 9zm-9-5v5l3 2",
};

function Icon({ name }: { name: keyof typeof icons }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.55"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={icons[name]} />
    </svg>
  );
}
const weekdays = "日一二三四五六";
const monthsChinese = "一 二 三 四 五 六 七 八 九 十 十一 十二".split(" ");
const monthLabel = (ym: string) =>
  ym.slice(0, 4) + " 年 " + Number(ym.slice(-2)) + " 月";
const dayOfWeek = (date: string) => new Date(date + "T12:00:00Z").getUTCDay();
const cls = (...names: (string | false)[]) => names.filter(Boolean).join(" ");

function Entry({
  entry,
  searching,
}: {
  entry: DiaryListing;
  searching: boolean;
}) {
  const d = entry.date;
  const stamp = (
    <time dateTime={d}>
      {d.slice(-2)}
      <small>
        {searching
          ? d.slice(0, 7).replace("-", ".")
          : "周" + weekdays[dayOfWeek(d)]}
      </small>
    </time>
  );
  if (entry.mode === "locked")
    return (
      <div className={cls(styles.entry, styles.locked)}>
        {stamp}
        <span className={styles.row}>
          <Icon name="lock" />
          这一页只写给自己。
        </span>
      </div>
    );
  const summary = entry.body.trim().split("\n", 1)[0];
  return (
    <Link className={styles.entry} prefetch={false} href={`/diary/${entry.id}`}>
      {stamp}
      <span>
        <strong>{entry.title || "无题"}</strong>
        {summary && <span className={styles.summary}>{summary}</span>}
      </span>
      <span className={styles.arrow}>
        <Icon name="arrow" />
      </span>
    </Link>
  );
}

interface DirectoryProps {
  entries: DiaryListing[];
  today: string;
  admin: boolean;
}

export function DiaryDirectory({ entries, today, admin }: DirectoryProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const shelf = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (canvas.current) paintLake(canvas.current);
  }, []);
  const months = [...new Set(entries.map((e) => e.date.slice(0, 7)))];
  if (!months.length) months.push(today.slice(0, 7));
  const params = useSearchParams();
  const pos = Math.max(0, months.indexOf(params.get("month") || ""));
  const month = months[pos];
  const [year, number] = month.split("-").map(Number);
  const days = new Date(Date.UTC(year, number, 0)).getUTCDate();
  const offset = (dayOfWeek(month + "-01") + 6) % 7;
  const [expanded, setExpanded] = useState(false);
  const [filter, setFilter] = useState("");
  const [search, setSearch] = useState(false);
  const [query, setQuery] = useState("");
  const term = query.trim().toLowerCase();
  const published = entries.filter((e) => e.mode === "public");
  const past = published.find(
    (e) =>
      e.date.slice(4) === today.slice(4) &&
      e.date.slice(0, 4) < today.slice(0, 4),
  );
  const anniversary = past && (
    <Link
      className={styles.anniversary}
      prefetch={false}
      href={`/diary/${past.id}`}
    >
      <span className={cls(styles.sub, styles.row)}>
        <Icon name="clock" />
        那年今日
      </span>
      <span className={styles.between}>
        {past.title || "无题"}
        <Icon name="arrow" />
      </span>
      <span className={styles.sub}>{past.date.replaceAll("-", ".")}</span>
    </Link>
  );
  const byDate = new Map<string, DiaryListing[]>();
  const monthly = entries.filter((e) => e.date.startsWith(month));
  for (const entry of monthly) {
    const list = byDate.get(entry.date) ?? [];
    list.push(entry);
    byDate.set(entry.date, list);
  }
  const filtered = term
    ? published.filter(
        (e) =>
          e.title.toLowerCase().includes(term) ||
          e.body.toLowerCase().includes(term),
      )
    : filter
      ? (byDate.get(filter) ?? [])
      : monthly;
  function changeMonth(next: string) {
    setQuery("");
    setSearch(false);
    setFilter("");
    const url = new URL(location.href);
    url.searchParams.set("month", next);
    history.replaceState(null, "", url);
    if (shelf.current && shelf.current.getBoundingClientRect().top < 0)
      shelf.current.scrollIntoView();
  }
  function chooseDate(date: string, list: DiaryListing[]) {
    if (list.length === 1 && list[0].mode === "public") {
      window.location.assign("/diary/" + list[0].id);
      return;
    }
    setSearch(false);
    setQuery("");
    setFilter(date === filter ? "" : date);
  }
  const older = months[pos + 1],
    newer = months[pos - 1];
  return (
    <div className={styles.directory}>
      <nav className={styles.nav}>
        <Link className={styles.brand} href="/" aria-label="Wincy 个人主页">
          <img alt="" src="/avatar.webp" width={33} height={47} />
          Wincy
        </Link>
        {admin && (
          <div className={styles.actions}>
            <Link href="/admin/diary">管理</Link>
            <Link
              className={cls(styles.solid, styles.icon)}
              href="/admin/diary?new=1"
            >
              <Icon name="pen" />
              写日记
            </Link>
          </div>
        )}
      </nav>
      <header className={cls(styles.hero, styles.rule)}>
        <div>
          <h1>
            日记本
            <span className={styles.script} lang="en">
              Diary
            </span>
          </h1>
          <p>有些日子，想把它们留下来。</p>
        </div>
        <canvas ref={canvas} width={2100} height={600} aria-hidden="true" />
      </header>
      <div ref={shelf} className={styles.shelf}>
        <aside className={cls(styles.side, !expanded && styles.fold)}>
          <div className={cls(styles.monthbar, styles.between)}>
            <div className={styles.selector}>
              <select
                aria-label="跳转月份"
                value={month}
                onChange={(e) => changeMonth(e.target.value)}
              >
                {months.map((m) => (
                  <option key={m} value={m}>
                    {monthLabel(m)}
                  </option>
                ))}
              </select>
              <Icon name="down" />
            </div>
            <div className={styles.row}>
              <button
                className={cls(styles.icon, styles.smallOnly)}
                aria-label={expanded ? "收起日历" : "展开日历"}
                aria-expanded={expanded}
                onClick={() => setExpanded(!expanded)}
              >
                <Icon name="cal" />
              </button>
              <button
                className={styles.icon}
                disabled={!older}
                aria-label="上个有记录的月份"
                onClick={() => changeMonth(older)}
              >
                <Icon name="left" />
              </button>
              <button
                className={styles.icon}
                disabled={!newer}
                aria-label="下个有记录的月份"
                onClick={() => changeMonth(newer)}
              >
                <Icon name="right" />
              </button>
            </div>
          </div>
          <div className={styles.cal}>
            {Array.from("一二三四五六日", (d) => (
              <small key={d}>{d}</small>
            ))}
            {Array.from({ length: days }, (_, i) => {
              const date = month + "-" + String(i + 1).padStart(2, "0");
              const list = byDate.get(date) ?? [];
              const locked =
                list.length > 0 && list.every((e) => e.mode === "locked");
              const current = date === (filter || today);
              return (
                <button
                  key={date}
                  className={cls(
                    styles.day,
                    locked && styles.lockday,
                    current && styles.current,
                  )}
                  disabled={!list.length}
                  style={i === 0 ? { gridColumnStart: offset + 1 } : undefined}
                  aria-label={
                    date +
                    (!list.length ? "" : locked ? " 私密页" : " 查看日记")
                  }
                  aria-current={date === today ? "date" : undefined}
                  onClick={() => chooseDate(date, list)}
                >
                  <span>{i + 1}</span>
                </button>
              );
            })}
          </div>
          <div className={styles.desktop}>{anniversary}</div>
        </aside>
        <section className={styles.entries}>
          <header className={cls(styles.tools, styles.between)}>
            <h2>
              <span className={styles.desktop}>
                {term ? "搜索结果" : monthsChinese[number - 1] + "月"}
              </span>
              <span className={styles.smallOnly}>
                {term ? "搜索结果" : "日记目录"}
              </span>
            </h2>
            <div className={styles.actions}>
              {published.length > 0 && (
                <>
                  <button
                    className={styles.icon}
                    onClick={() =>
                      window.location.assign(
                        "/diary/" +
                          published[
                            Math.floor(Math.random() * published.length)
                          ].id,
                      )
                    }
                  >
                    <Icon name="random" />
                    随便翻一页
                  </button>
                  <button
                    className={styles.icon}
                    aria-expanded={search}
                    aria-label={search ? "收起搜索" : "搜索日记"}
                    onClick={() => {
                      setFilter("");
                      setQuery("");
                      setSearch(!search);
                    }}
                  >
                    <Icon name={search ? "close" : "search"} />
                  </button>
                </>
              )}
            </div>
          </header>
          {search && (
            <div className={cls(styles.row, styles.rule, styles.searchbar)}>
              <input
                type="search"
                autoFocus
                aria-label="搜索关键词"
                placeholder="搜索标题或正文"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
          )}
          {filter && (
            <button
              className={cls(styles.filter, styles.icon)}
              onClick={() => setFilter("")}
            >
              {filter.replaceAll("-", ".")}
              <Icon name="close" />
            </button>
          )}
          {!filtered.length && (
            <p className={styles.empty}>
              {term ? "没有找到日记。" : "还没有留下日记。"}
            </p>
          )}
          {filtered.map((entry, i) => (
            <Entry
              key={entry.mode === "locked" ? entry.date + "-" + i : entry.id}
              entry={entry}
              searching={!!term}
            />
          ))}
          {!term && older && (
            <button
              className={cls(styles.icon, styles.more)}
              onClick={() => changeMonth(older)}
            >
              {monthLabel(older)}
              <Icon name="down" />
            </button>
          )}
          <div className={styles.smallOnly}>{anniversary}</div>
        </section>
      </div>
    </div>
  );
}
