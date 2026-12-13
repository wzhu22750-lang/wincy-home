"use client";

import { Fragment, useMemo, useRef, useState } from "react";
import type { FragmentItem, SiteSettings } from "@/lib/types";
import { QuickNoteForm } from "./QuickNoteForm";
import { SplitPageShell } from "./SplitPageShell";
import shell from "./SplitPageShell.module.css";

function extractYear(item: FragmentItem): string {
  const fromLabel = item.dateLabel.match(/^(\d{4})/)?.[1];
  if (fromLabel) return fromLabel;
  const fromPublished = item.publishedAt?.match(/^(\d{4})/)?.[1];
  return fromPublished ?? "其他";
}

export function FragmentsView({
  fragments,
  settings,
}: {
  fragments: FragmentItem[];
  settings: SiteSettings;
}) {
  const scrollRef = useRef<HTMLDivElement>(null);

  const yearArchives = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of fragments) {
      const y = extractYear(item);
      counts.set(y, (counts.get(y) ?? 0) + 1);
    }
    return [...counts.entries()].sort((a, b) => b[0].localeCompare(a[0]));
  }, [fragments]);

  const years = useMemo(() => yearArchives.map(([y]) => y), [yearArchives]);
  const [selectedYear, setSelectedYear] = useState<string>("all");

  const filtered = useMemo(() => {
    if (selectedYear === "all") return fragments;
    return fragments.filter((item) => extractYear(item) === selectedYear);
  }, [fragments, selectedYear]);

  function handleSelectYear(year: string) {
    setSelectedYear(year);
    scrollRef.current?.scrollTo({ top: 0, behavior: "smooth" });
  }

  const fixedTop =
    years.length > 0 ? (
      <div className={shell.filterRow}>
        <nav className={shell.yearTabs} aria-label="按年份筛选">
          {years.map((year) => {
            const active = selectedYear === year;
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
              selectedYear === "all"
                ? `${shell.yearTab} ${shell.yearTabActive}`
                : shell.yearTab
            }
            aria-pressed={selectedYear === "all"}
            onClick={() => handleSelectYear("all")}
          >
            全部
          </button>
        </nav>
      </div>
    ) : null;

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
              const active = selectedYear === year;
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
      onCurrentNavClick={() => handleSelectYear("all")}
      fixedTop={fixedTop}
      sidebarBottom={sidebarBottom}
    >
      <ul className="fragment-list">
        {filtered.length === 0 ? (
          <li className="admin-empty">暂时还没有记下碎碎念。</li>
        ) : (
          filtered.map((item) => (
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
    </SplitPageShell>
  );
}
