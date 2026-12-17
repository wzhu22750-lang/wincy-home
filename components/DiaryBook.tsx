"use client";

import { usePathname } from "next/navigation";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { consumeEntrySource, setEntrySource, trackEvent } from "@/lib/analytics-client";
import { setArticleTurnDirection } from "@/lib/diary-morph";
import type { DiaryEntry, DiaryListing, PublicDiary } from "@/lib/diary-types";
import type { SiteSettings } from "@/lib/types";
import { AskForm } from "./AskForm";
import { DiaryArticle } from "./DiaryArticle";
import { DiaryCalendar } from "./DiaryCalendar";
import { DiaryDirectory } from "./DiaryDirectory";
import { DiaryLink, openDiary } from "./DiaryLink";
import { Magnetic } from "./Magnetic";
import { QuickNoteForm } from "./QuickNoteForm";
import { SplitPageShell } from "./SplitPageShell";
import shell from "./SplitPageShell.module.css";
import styles from "./DiaryArticle.module.css";

type Media = Pick<DiaryEntry, "image" | "ink">;

const mediaCache = new Map<string, Media>();
let cachedAdminStatus: boolean | null = null;

function Reader({
  entry,
  entries,
  today,
  admin,
  settings,
  previous,
  next,
  random,
  back,
}: {
  entry: PublicDiary;
  entries: DiaryListing[];
  today: string;
  admin: boolean;
  settings: SiteSettings;
  previous?: string;
  next?: string;
  random?: string;
  back: string;
}) {
  const cacheKey = `${entry.id}:${entry.revision}`;
  const [media, setMedia] = useState<Media | null>(() => mediaCache.get(cacheKey) ?? null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [calendarMonth, setCalendarMonth] = useState(entry.date.slice(0, 7));
  const scrollRef = useRef<HTMLDivElement>(null);
  const progressRef = useRef<HTMLDivElement>(null);
  const endSentinelRef = useRef<HTMLDivElement>(null);

  // Track visitor view, active foreground reading duration, max scroll depth & completion
  useEffect(() => {
    if (admin) return;
    const viewKey = `wincy_diary_view:${entry.id}`;
    const doneKey = `wincy_diary_done:${entry.id}`;
    const entrySrc = consumeEntrySource() || "direct";

    try {
      if (!sessionStorage.getItem(viewKey)) {
        sessionStorage.setItem(viewKey, "1");
        trackEvent({
          eventType: "diary_view",
          path: `/diary/${entry.id}`,
          diaryId: entry.id,
          entrySrc,
        });
      }
    } catch {
      trackEvent({
        eventType: "diary_view",
        path: `/diary/${entry.id}`,
        diaryId: entry.id,
        entrySrc,
      });
    }

    let alreadyDone = false;
    try {
      alreadyDone = Boolean(sessionStorage.getItem(doneKey));
    } catch {
      alreadyDone = false;
    }

    // Track true foreground active duration (excluding background tab time)
    let activeMs = 0;
    let visibleSince: number | null = document.hidden ? null : Date.now();
    let maxScroll = 0;
    let reachedBottom = false;
    let reportedComplete = alreadyDone;
    let leftReported = false;

    const getActiveMs = () =>
      activeMs + (visibleSince !== null ? Date.now() - visibleSince : 0);

    const onVisChange = () => {
      if (document.hidden) {
        if (visibleSince !== null) {
          activeMs += Date.now() - visibleSince;
          visibleSince = null;
        }
      } else {
        visibleSince = Date.now();
      }
    };

    const computeScrollPct = () => {
      const scroller = scrollRef.current;
      let ratio = 0;
      if (scroller && scroller.scrollHeight > scroller.clientHeight + 8) {
        ratio = scroller.scrollTop / (scroller.scrollHeight - scroller.clientHeight);
      } else {
        const doc = document.documentElement;
        const max = doc.scrollHeight - window.innerHeight;
        ratio = max > 8 ? window.scrollY / max : 1;
      }
      const pct = Math.max(0, Math.min(100, Math.round(ratio * 100)));
      if (pct > maxScroll) maxScroll = pct;
      if (maxScroll >= 85) reachedBottom = true;
    };

    const tryComplete = () => {
      if (reportedComplete || !reachedBottom || getActiveMs() < 3000) return;
      reportedComplete = true;
      try {
        sessionStorage.setItem(doneKey, "1");
      } catch {
        // ignore storage errors
      }
      trackEvent({
        eventType: "diary_complete",
        path: `/diary/${entry.id}`,
        diaryId: entry.id,
        entrySrc,
        durationMs: getActiveMs(),
        maxScroll: Math.max(maxScroll, 85),
      });
    };

    const onScroll = () => {
      computeScrollPct();
      tryComplete();
    };

    const reportLeave = () => {
      if (leftReported) return;
      leftReported = true;
      computeScrollPct();
      const durationMs = getActiveMs();
      if (durationMs < 300) return;
      trackEvent({
        eventType: "diary_leave",
        path: `/diary/${entry.id}`,
        diaryId: entry.id,
        entrySrc,
        durationMs,
        maxScroll,
      });
    };

    computeScrollPct();
    const timer = window.setTimeout(() => {
      computeScrollPct();
      tryComplete();
    }, 3100);

    const sentinel = endSentinelRef.current;
    let io: IntersectionObserver | null = null;
    if (sentinel) {
      io = new IntersectionObserver(
        (items) => {
          if (items.some((item) => item.isIntersecting)) {
            reachedBottom = true;
            maxScroll = Math.max(maxScroll, 95);
            tryComplete();
            io?.disconnect();
          }
        },
        { threshold: 0.1 },
      );
      io.observe(sentinel);
    }

    const scroller = scrollRef.current;
    document.addEventListener("visibilitychange", onVisChange);
    scroller?.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("pagehide", reportLeave);

    return () => {
      window.clearTimeout(timer);
      io?.disconnect();
      document.removeEventListener("visibilitychange", onVisChange);
      scroller?.removeEventListener("scroll", onScroll);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("pagehide", reportLeave);
      reportLeave();
    };
  }, [entry.id, admin]);

  useEffect(() => {
    setCalendarMonth(entry.date.slice(0, 7));
    scrollRef.current?.scrollTo({ top: 0 });
    if (progressRef.current) progressRef.current.style.transform = "scaleX(0)";
  }, [entry.id, entry.date]);

  useEffect(() => {
    const scroller = scrollRef.current;
    const bar = progressRef.current;
    if (!bar) return;

    const update = () => {
      let ratio = 0;
      if (scroller && scroller.scrollHeight > scroller.clientHeight + 8) {
        ratio = scroller.scrollTop / (scroller.scrollHeight - scroller.clientHeight);
      } else {
        const doc = document.documentElement;
        const max = doc.scrollHeight - window.innerHeight;
        ratio = max > 8 ? window.scrollY / max : 0;
      }
      bar.style.transform = `scaleX(${Math.max(0, Math.min(1, ratio)).toFixed(4)})`;
    };

    update();
    scroller?.addEventListener("scroll", update, { passive: true });
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update, { passive: true });
    return () => {
      scroller?.removeEventListener("scroll", update);
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, [entry.id]);

  useEffect(() => {
    if (!entry.hasMedia) return;
    const hit = mediaCache.get(cacheKey);
    if (hit) {
      setMedia(hit);
      return;
    }
    const controller = new AbortController();
    fetch(`/api/diary/${entry.id}/media?v=${entry.revision}`, {
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) throw new Error();
        const payload = (await response.json()) as Media;
        mediaCache.set(cacheKey, payload);
        setMedia(payload);
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, [entry.id, entry.revision, entry.hasMedia, cacheKey, attempt]);

  const yearArchives = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of entries) {
      const y = item.date.slice(0, 4);
      counts.set(y, (counts.get(y) ?? 0) + 1);
    }
    return [...counts.entries()].sort((a, b) => b[0].localeCompare(a[0]));
  }, [entries]);

  const entryYear = entry.date.slice(0, 4);

  function handleCalendarSelect(date: string, list: DiaryListing[]) {
    const firstPublic = list.find((item): item is PublicDiary => item.mode === "public");
    if (firstPublic) {
      if (firstPublic.id !== entry.id) {
        setEntrySource("calendar");
        openDiary(`/diary/${firstPublic.id}`);
      }
      return;
    }
    openDiary(`/diary?month=${date.slice(0, 7)}`);
  }

  const sidebarBottom = (
    <>
      <hr className={shell.sideDivider} />

      <section className={shell.sideBlock} aria-labelledby="reader-archive-heading">
        <h2 id="reader-archive-heading" className={shell.sideLabel}>
          归档 / Archives
        </h2>
        {yearArchives.length === 0 ? (
          <p className={shell.sideMuted}>暂无归档</p>
        ) : (
          <ul className={shell.sideList}>
            {yearArchives.map(([year, count]) => {
              const latestInYear = entries.find((item) => item.date.startsWith(year));
              const href = latestInYear
                ? `/diary?month=${latestInYear.date.slice(0, 7)}`
                : "/diary";
              return (
                <li key={year}>
                  <DiaryLink
                    href={href}
                    className={
                      year === entryYear
                        ? `${shell.sideLink} ${shell.archiveActive}`
                        : shell.sideLink
                    }
                  >
                    <span>{year}</span>
                    <span className={shell.archiveRight}>
                      <span className={shell.archiveCount}>({count})</span>
                      <span className={shell.sideArrow} aria-hidden="true">
                        →
                      </span>
                    </span>
                  </DiaryLink>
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
    <div className="diary-page">
      <div className={styles.readProgress} aria-hidden="true">
        <div ref={progressRef} className={styles.readProgressFill} />
      </div>
      <SplitPageShell
        activeNav="diary"
        subtitlePrefix="日记本 / Diary"
        settings={settings}
        ariaLabel={entry.title || "日记正文"}
        scrollRef={scrollRef}
        backLink={
          <DiaryLink className={shell.backHome} href={back}>
            ← 返回日记本 / Diary
          </DiaryLink>
        }
        mobileBackLink={
          <DiaryLink className={shell.mobileHomeLink} href={back}>
            <span aria-hidden="true">←</span>
            <span>日记本</span>
          </DiaryLink>
        }
        topRight={
          random ? (
            <span
              onPointerDown={() => {
                setEntrySource("random");
                setArticleTurnDirection("random");
              }}
            >
              <DiaryLink href={"/diary/" + random}>随便翻一页</DiaryLink>
            </span>
          ) : undefined
        }
        onCurrentNavClick={() => openDiary(back)}
        hideSidebarTopOnMobile={true}
        sidebarTop={
          <DiaryCalendar
            entries={entries}
            today={today}
            month={calendarMonth}
            selectedDate={entry.date}
            onChangeMonth={setCalendarMonth}
            onSelectDate={handleCalendarSelect}
          />
        }
        sidebarBottom={sidebarBottom}
      >
        <div className={styles.readerBody}>
          <DiaryArticle
            entry={{
              ...entry,
              image: media?.image ?? null,
              ink: media?.ink ?? null,
            }}
          >
            {entry.hasMedia && !media && (
              <div className={styles.mediaStatus} role="status">
                {failed ? (
                  <button
                    className="back-btn"
                    onClick={() => {
                      setFailed(false);
                      setAttempt((n) => n + 1);
                    }}
                  >
                    附件未能加载，点击重试
                  </button>
                ) : (
                  "正在加载配图或手写内容…"
                )}
              </div>
            )}
          </DiaryArticle>
          <div ref={endSentinelRef} style={{ height: 1 }} aria-hidden="true" />

          <div className={styles.bottom}>
            <details className={styles.letter}>
              <summary>给这一天的我，写一封回信</summary>
              <AskForm diaryId={entry.id} />
            </details>
            <nav className={styles.pager}>
              {previous ? (
                <Magnetic strength={4}>
                  <span
                    onPointerDown={() => {
                      setEntrySource("prev");
                      setArticleTurnDirection("prev");
                    }}
                  >
                    <DiaryLink href={"/diary/" + previous}>← 上一篇</DiaryLink>
                  </span>
                </Magnetic>
              ) : (
                <span />
              )}
              <Magnetic strength={4}>
                <DiaryLink href={back}>回到目录</DiaryLink>
              </Magnetic>
              {next ? (
                <Magnetic strength={4}>
                  <span
                    onPointerDown={() => {
                      setEntrySource("next");
                      setArticleTurnDirection("next");
                    }}
                  >
                    <DiaryLink href={"/diary/" + next}>下一篇 →</DiaryLink>
                  </span>
                </Magnetic>
              ) : (
                <span />
              )}
            </nav>
          </div>
        </div>
      </SplitPageShell>
    </div>
  );
}

// Retain only this tab's snapshot. Refresh it in the background so that
// returning from a long read never waits for a database round trip.
function useDirectory(initial: DiaryListing[]) {
  const [entries, setEntries] = useState(initial);
  const tagRef = useRef<string | null>(null);

  async function refreshNow(force = false) {
    try {
      const res = await fetch("/api/diary", {
        cache: "no-store",
        headers: !force && tagRef.current ? { "If-None-Match": tagRef.current } : {},
      });
      if (res.ok) {
        setEntries(await res.json());
        tagRef.current = res.headers.get("ETag");
      }
    } catch {
      // Keep the last successful view when offline.
    }
  }

  useEffect(() => {
    setEntries(initial);
    const controller = new AbortController();
    let pending = false;
    async function refresh() {
      if (document.hidden || pending) return;
      pending = true;
      try {
        const res = await fetch("/api/diary", {
          cache: "no-store",
          signal: controller.signal,
          headers: tagRef.current ? { "If-None-Match": tagRef.current } : {},
        });
        if (res.ok) {
          setEntries(await res.json());
          tagRef.current = res.headers.get("ETag");
        }
      } catch {
        // Keep the last successful view when offline.
      } finally {
        pending = false;
      }
    }
    const interval = window.setInterval(refresh, 120_000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      controller.abort();
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [initial]);

  return { entries, refreshNow };
}

export function DiaryBook({
  initial,
  initialUnlocked = false,
  today,
  settings,
}: {
  initial: DiaryListing[];
  initialUnlocked?: boolean;
  today: string;
  settings: SiteSettings;
}) {
  const { entries, refreshNow } = useDirectory(initial);
  const [unlocked, setUnlocked] = useState(initialUnlocked);
  const [admin, setAdmin] = useState(() => cachedAdminStatus ?? false);
  const path = usePathname();
  const id = path === "/diary" ? null : path.split("/")[2]?.toLowerCase();
  const published = useMemo(
    () => entries.filter((e) => e.mode === "public"),
    [entries],
  );
  const pos = published.findIndex((e) => e.id === id);
  const entry = published[pos];
  const last = useRef(path);
  const [origin, setOrigin] = useState<string | null>(null);

  async function handleUnlocked() {
    setUnlocked(true);
    await refreshNow(true);
  }

  async function handleLock() {
    await fetch("/api/diary/unlock", { method: "DELETE" }).catch(() => {});
    setUnlocked(false);
    await refreshNow(true);
  }

  useEffect(() => {
    setUnlocked(initialUnlocked);
  }, [initialUnlocked]);

  useEffect(() => {
    if (cachedAdminStatus !== null) return;
    let active = true;
    fetch("/api/admin/status", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { admin?: boolean } | null) => {
        if (active && typeof data?.admin === "boolean") {
          cachedAdminStatus = data.admin;
          setAdmin(data.admin);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useLayoutEffect(() => {
    const from = window.history.state?.diaryOrigin;
    setOrigin(from?.month ?? null);
    if (last.current !== path) {
      window.scrollTo(0, id ? 0 : (from?.scroll ?? 0));
      last.current = path;
    }
    document.title = id ? "日记 · Wincy" : "日记本 · Wincy";
  }, [path, id]);

  const random = useMemo(() => {
    if (published.length <= 1 || pos < 0) return undefined;
    const step = ((pos * 7 + published.length) % (published.length - 1)) + 1;
    return published[(pos + step) % published.length].id;
  }, [published, pos]);

  return (
    <>
      <div className="diary-page diary-index" hidden={Boolean(id)}>
        <DiaryDirectory
          entries={entries}
          today={today}
          admin={admin}
          active={!id}
          unlocked={unlocked}
          onUnlocked={handleUnlocked}
          onLock={handleLock}
          settings={settings}
        />
      </div>
      {entry ? (
        <Reader
          key={entry.id + ":" + entry.revision}
          entry={entry}
          entries={entries}
          today={today}
          admin={admin}
          settings={settings}
          previous={published[pos + 1]?.id}
          next={published[pos - 1]?.id}
          random={random}
          back={"/diary?month=" + (origin ?? entry.date.slice(0, 7))}
        />
      ) : id ? (
        <section className="subpage">
          <DiaryLink href="/diary">← 日记本</DiaryLink>
          <p>这篇日记已不可见。</p>
        </section>
      ) : null}
    </>
  );
}
