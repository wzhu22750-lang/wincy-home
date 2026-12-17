"use client";

import Link from "next/link";
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import adminStyles from "@/app/admin/AdminLayout.module.css";
import type { DiaryEntry, DiaryStatsMap, DiarySummary } from "@/lib/diary-types";
import { DiaryArticle } from "./DiaryArticle";
import { HandwritingPad } from "./HandwritingPad";
import { Magnetic } from "./Magnetic";
import { MorphAvatar, MorphName } from "./MorphAvatar";
import styles from "./DiaryManager.module.css";

type Library = {
  entries: DiarySummary[];
  draft: DiaryEntry | null;
  draftVersion: string | null;
  featuredId?: string | null;
  stats?: DiaryStatsMap;
};
const modes = {
  locked: "私密 · 留锁页",
  private: "私密 · 完全隐藏",
  public: "公开",
  draft: "草稿",
};

function blankEntry(): DiaryEntry {
  const now = new Date(Date.now() + 8 * 3600000).toISOString();
  return {
    id: "",
    revision: 0,
    date: now.slice(0, 10),
    time: now.slice(11, 16),
    place: "",
    weather: "",
    title: "",
    body: "",
    image: null,
    ink: null,
    mode: "locked",
  };
}

async function request<T>(params = "", method = "GET", body?: object): Promise<T> {
  const response = await fetch("/api/admin/diary" + params, {
    method,
    cache: "no-store",
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const result = await response.json().catch(() => null);
  if (response.status === 401) throw new Error("登录已过期，请在新标签页登录后重试。");
  if (!response.ok || !result) throw new Error(result?.error || "未能完成操作，请重试。");
  return result;
}

function message(error: unknown) {
  if (error instanceof TypeError) return "网络连接失败，请检查网络后重试。";
  return error instanceof Error ? error.message : "请求失败，请稍后重试。";
}

async function compress(file: File) {
  if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
    throw new Error("请选择 JPG、PNG 或 WebP 图片。");
  }
  const bitmap = await createImageBitmap(file);
  try {
    const canvas = document.createElement("canvas");
    const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("当前浏览器无法处理图片。");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.85, 0.72, 0.58, 0.45]) {
      const data = canvas.toDataURL("image/jpeg", quality);
      if (data.startsWith("data:image/jpeg;base64,") && data.length <= 2_000_000) return data;
    }
    throw new Error("压缩后图片仍太大，请选择较小的图片。");
  } finally {
    bitmap.close();
  }
}

const weatherPresets = ["晴", "晴冷", "多云", "阴", "小雨", "雨", "初雪", "雪", "微风", "风"];

export function DiaryManager({ startNew }: { startNew: boolean }) {
  const [library, setLibrary] = useState<Library | null>(null);
  const [editing, setEditing] = useState<DiaryEntry | null>(null);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState("");
  const [yearFilter, setYearFilter] = useState<string>("all");
  const [modeFilter, setModeFilter] = useState<"all" | "public" | "locked" | "private">("all");
  const [sortBy, setSortBy] = useState<"date" | "views">("date");
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [exportingCsv, setExportingCsv] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    request<Library>()
      .then((data) => {
        if (cancelled) return;
        setLibrary(data);
        if (startNew && !data.draft) setEditing(blankEntry());
      })
      .catch((error) => {
        if (!cancelled) setFeedback(message(error));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [startNew]);

  const yearCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const row of library?.entries ?? []) {
      const y = row.date.slice(0, 4);
      map.set(y, (map.get(y) ?? 0) + 1);
    }
    return [...map.entries()].sort((a, b) => b[0].localeCompare(a[0]));
  }, [library]);

  const years = useMemo(() => yearCounts.map(([y]) => y), [yearCounts]);

  const counts = useMemo(() => {
    const rows = library?.entries ?? [];
    return {
      total: rows.length,
      public: rows.filter((r) => r.mode === "public").length,
      locked: rows.filter((r) => r.mode === "locked").length,
      private: rows.filter((r) => r.mode === "private").length,
    };
  }, [library]);

  const analytics = useMemo(() => {
    const statsMap = library?.stats ?? {};
    let views = 0;
    let completes = 0;
    for (const row of library?.entries ?? []) {
      const s = statsMap[row.id];
      if (s) {
        views += s.views;
        completes += s.completes;
      }
    }
    const rate = views > 0 ? Math.min(100, Math.round((completes / views) * 100)) : 0;
    return { views, completes, rate };
  }, [library]);

  const filteredEntries = useMemo(() => {
    const rows = library?.entries ?? [];
    const statsMap = library?.stats ?? {};
    const list = rows.filter((row) => {
      if (yearFilter !== "all" && !row.date.startsWith(yearFilter)) return false;
      if (modeFilter !== "all" && row.mode !== modeFilter) return false;
      return true;
    });
    if (sortBy === "views") {
      return [...list].sort((a, b) => {
        const av = statsMap[a.id]?.views ?? 0;
        const bv = statsMap[b.id]?.views ?? 0;
        if (bv !== av) return bv - av;
        const ac = statsMap[a.id]?.completes ?? 0;
        const bc = statsMap[b.id]?.completes ?? 0;
        if (bc !== ac) return bc - ac;
        return (b.date + b.time).localeCompare(a.date + a.time);
      });
    }
    return list;
  }, [library, yearFilter, modeFilter, sortBy]);

  if (editing && library) {
    return (
      <Editor
        initial={editing}
        draftVersion={library.draftVersion}
        onExit={(draft, draftVersion, saved, deleted, warning) => {
          let entries = library.entries;
          if (saved) {
            const { id, date, time, title, place, weather, mode, revision } = saved;
            entries = [
              { id, date, time, title, place, weather, mode, revision },
              ...entries.filter((row) => row.id !== id),
            ].sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time));
          }
          if (deleted) entries = entries.filter((row) => row.id !== deleted);
          setLibrary({
            entries,
            draft,
            draftVersion,
            featuredId: library.featuredId,
            stats: library.stats,
          });
          setEditing(null);
          setFeedback(warning || (saved ? "已保存 · " + modes[saved.mode] : ""));
          if (startNew) window.history.replaceState(null, "", "/admin/diary");
          window.scrollTo(0, 0);
        }}
      />
    );
  }

  async function open(id?: string) {
    if (!library || loading) return;
    if (library.draft && library.draft.id === (id || "")) {
      setEditing(library.draft);
      return;
    }
    if (library.draft && !window.confirm("打开其他日记将丢弃未完成的草稿。确定继续？")) return;
    setLoading(true);
    setFeedback("");
    try {
      const entry = id
        ? (await request<{ entry: DiaryEntry }>("?id=" + encodeURIComponent(id))).entry
        : blankEntry();
      if (library.draft) {
        await request("?draft=1&version=" + library.draftVersion, "DELETE");
        setLibrary({ ...library, draft: null, draftVersion: null });
      }
      setEditing(entry);
      window.scrollTo(0, 0);
    } catch (error) {
      setFeedback(message(error));
    } finally {
      setLoading(false);
    }
  }

  async function quickSetMode(row: DiarySummary, nextMode: "public" | "locked" | "private") {
    if (!library || row.mode === nextMode || togglingId) return;
    setTogglingId(row.id);
    setFeedback("");
    try {
      const { entry: updated } = await request<{
        entry: { id: string; mode: DiaryEntry["mode"]; revision: number };
      }>("", "PATCH", { id: row.id, revision: row.revision, mode: nextMode });
      setLibrary((prev) =>
        prev
          ? {
              ...prev,
              entries: prev.entries.map((item) =>
                item.id === updated.id
                  ? { ...item, mode: updated.mode, revision: updated.revision }
                  : item,
              ),
            }
          : prev,
      );
      setFeedback(`已将《${row.title || row.date}》设为${modes[updated.mode]}`);
    } catch (error) {
      setFeedback(message(error));
    } finally {
      setTogglingId(null);
    }
  }

  async function quickSetFeatured(row: DiarySummary) {
    if (!library || togglingId || row.mode !== "public") return;
    const isCurrent = library.featuredId === row.id;
    const nextId = isCurrent ? null : row.id;
    setTogglingId(row.id);
    setFeedback("");
    try {
      const res = await request<{ featuredId: string | null }>("", "PATCH", {
        featuredId: nextId,
      });
      setLibrary((prev) => (prev ? { ...prev, featuredId: res.featuredId } : prev));
      setFeedback(
        res.featuredId
          ? `已将《${row.title || row.date}》设为首页日记精选`
          : "已取消首页固定精选（将默认展示最新公开日记）",
      );
    } catch (error) {
      setFeedback(message(error));
    } finally {
      setTogglingId(null);
    }
  }

  function scrollTop() {
    scrollRef.current?.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function handleExportCsv() {
    if (exportingCsv) return;
    setExportingCsv(true);
    setFeedback("");
    try {
      const res = await fetch("/api/admin/analytics/export", { cache: "no-store" });
      if (!res.ok) {
        const json = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(json?.error || "导出失败，请稍后重试。");
      }
      const blob = await res.blob();
      const cd = res.headers.get("Content-Disposition") || "";
      const match = cd.match(/filename="([^"]+)"/);
      const filename = match?.[1] || "wincy-analytics.csv";
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setFeedback(`已导出阅读明细：${filename}`);
    } catch (error) {
      setFeedback(message(error));
    } finally {
      setExportingCsv(false);
    }
  }

  return (
    <div className={`split-page ${adminStyles.wrapper}`} aria-label="日记管理">
      <div className={adminStyles.layout}>
        {/* 左栏：固定头部 + 独立滚动日记列表 */}
        <div className={adminStyles.main}>
          <div className={adminStyles.mainFixed}>
            <div className={adminStyles.topBar}>
              <Magnetic strength={4}>
                <Link className={adminStyles.backHome} href="/admin">
                  ← 返回站长后台 / Admin
                </Link>
              </Magnetic>
              <div className={adminStyles.mobileOnly}>
                <button
                  className={styles.mobileWriteBtn}
                  disabled={loading || !library}
                  onClick={() => open()}
                >
                  写日记
                </button>
              </div>
            </div>

            <header className={adminStyles.header}>
              <MorphAvatar className={adminStyles.avatar} alt="Wincy" />
              <div className={adminStyles.identity}>
                <MorphName className={adminStyles.siteName}>Wincy</MorphName>
                <p className={adminStyles.subtitle}>
                  日记管理 / Diary Admin
                  {library
                    ? ` — 共 ${counts.total} 篇 · 公开 ${counts.public} · 留锁 ${counts.locked}`
                    : ""}
                </p>
              </div>
            </header>

            <hr className={adminStyles.divider} />

            {/* 移动端筛选栏（PC 端已移至右栏） */}
            {library && library.entries.length > 0 && (
              <div className={adminStyles.mobileOnly}>
                <div className={styles.filterBar}>
                  <nav className={styles.filterGroup} aria-label="按年份筛选">
                    {years.map((y) => (
                      <Fragment key={y}>
                        <button
                          type="button"
                          className={yearFilter === y ? styles.filterActive : styles.filterBtn}
                          onClick={() => setYearFilter(y)}
                        >
                          {y}
                        </button>
                        <span className={styles.dot} aria-hidden="true">
                          ·
                        </span>
                      </Fragment>
                    ))}
                    <button
                      type="button"
                      className={yearFilter === "all" ? styles.filterActive : styles.filterBtn}
                      onClick={() => setYearFilter("all")}
                    >
                      全部年份
                    </button>
                  </nav>
                  <nav className={styles.filterGroup} aria-label="按可见性筛选">
                    {(
                      [
                        ["all", "全部"],
                        ["public", "公开"],
                        ["locked", "留锁"],
                        ["private", "隐藏"],
                      ] as const
                    ).map(([key, label], idx) => (
                      <Fragment key={key}>
                        {idx > 0 && (
                          <span className={styles.dot} aria-hidden="true">
                            ·
                          </span>
                        )}
                        <button
                          type="button"
                          className={modeFilter === key ? styles.filterActive : styles.filterBtn}
                          onClick={() => setModeFilter(key)}
                        >
                          {label}
                        </button>
                      </Fragment>
                    ))}
                  </nav>
                </div>
              </div>
            )}
          </div>

          <div ref={scrollRef} className={adminStyles.scrollArea}>
            {feedback && (
              <p className={styles.status} role="status">
                {feedback}
              </p>
            )}
            {loading && (
              <p className={styles.status} role="status">
                正在读取…
              </p>
            )}
            {!loading && !library && (
              <button className={styles.link} onClick={() => window.location.reload()}>
                重新加载
              </button>
            )}
            {library?.draft && (
              <button
                className={styles.resume}
                disabled={loading}
                onClick={() => open(library.draft?.id)}
              >
                <span>继续写未完成草稿 · {library.draft.title || library.draft.date}</span>
                <span>→</span>
              </button>
            )}
            {library && filteredEntries.length === 0 && !library.draft && (
              <p className={styles.empty}>
                {library.entries.length === 0 ? "还没有日记。" : "当前筛选条件下没有日记。"}
              </p>
            )}
            {filteredEntries.map((row) => {
              const meta = [row.place?.trim(), row.weather?.trim()].filter(Boolean).join(" · ");
              const stat = library?.stats?.[row.id];
              const views = stat?.views ?? 0;
              const completes = stat?.completes ?? 0;
              const rate = views > 0 ? Math.min(100, Math.round((completes / views) * 100)) : 0;
              const isBusy = togglingId === row.id;
              return (
                <div className={styles.item} key={row.id}>
                  <button
                    type="button"
                    className={styles.itemBtn}
                    onClick={() => open(row.id)}
                    disabled={loading}
                  >
                    <time dateTime={row.date}>{row.date.replaceAll("-", ".")}</time>
                    <span className={styles.itemMain}>
                      <span className={styles.itemTitle}>{row.title || "无题"}</span>
                      <span className={styles.itemSubRow}>
                        {meta && <span className={styles.itemMeta}>{meta}</span>}
                        <span className={views > 0 ? styles.itemStat : styles.itemStatZero}>
                          {views > 0
                            ? `点击 ${views} · 看完 ${completes} (${rate}%)`
                            : "点击 0 · 看完 0"}
                        </span>
                      </span>
                    </span>
                  </button>
                  <div className={styles.quickModes} role="group" aria-label="快捷切换可见性">
                    {row.mode === "public" && (
                      <button
                        type="button"
                        className={
                          library?.featuredId === row.id
                            ? styles.featuredPillActive
                            : styles.featuredPill
                        }
                        aria-pressed={library?.featuredId === row.id}
                        disabled={loading || isBusy}
                        onClick={() => void quickSetFeatured(row)}
                        title="设为首页「日记精选」"
                      >
                        {library?.featuredId === row.id ? "★ 精选" : "☆ 精选"}
                      </button>
                    )}
                    {(
                      [
                        ["public", "公开"],
                        ["locked", "留锁"],
                        ["private", "隐藏"],
                      ] as const
                    ).map(([modeKey, label]) => {
                      const active = row.mode === modeKey;
                      return (
                        <button
                          key={modeKey}
                          type="button"
                          className={active ? styles.modePillActive : styles.modePill}
                          aria-pressed={active}
                          disabled={loading || isBusy || active}
                          onClick={() => void quickSetMode(row, modeKey)}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* 右栏：PC 端固定操作与筛选侧边栏 */}
        <aside className={adminStyles.sidebar} aria-label="日记管理侧边栏">
          <button
            type="button"
            className={styles.sideWriteBtn}
            disabled={loading || !library}
            onClick={() => open()}
          >
            写一篇新日记
          </button>

          <hr className={adminStyles.sideDivider} />

          <section className={adminStyles.sideBlock} aria-labelledby="diary-analytics-heading">
            <h2 id="diary-analytics-heading" className={adminStyles.sideLabel}>
              阅读统计 / Analytics
            </h2>
            <div className={adminStyles.sideStats}>
              <p>
                总点击 {analytics.views} · 看完 {analytics.completes}
                {analytics.views > 0 ? ` (${analytics.rate}%)` : ""}
              </p>
              <p className={styles.analyticsHint}>已自动排除站长本人浏览</p>
            </div>
            <div className={styles.sortRow}>
              <button
                type="button"
                className={sortBy === "date" ? styles.filterActive : styles.filterBtn}
                onClick={() => {
                  setSortBy("date");
                  scrollTop();
                }}
              >
                按日期
              </button>
              <span className={styles.dot} aria-hidden="true">
                ·
              </span>
              <button
                type="button"
                className={sortBy === "views" ? styles.filterActive : styles.filterBtn}
                onClick={() => {
                  setSortBy("views");
                  scrollTop();
                }}
              >
                按点击量
              </button>
            </div>
            <button
              type="button"
              className={styles.exportBtn}
              disabled={exportingCsv}
              onClick={() => void handleExportCsv()}
            >
              {exportingCsv ? "正在导出 CSV…" : "导出明细 CSV ↓"}
            </button>
          </section>

          <hr className={adminStyles.sideDivider} />

          <section className={adminStyles.sideBlock} aria-labelledby="diary-mode-heading">
            <h2 id="diary-mode-heading" className={adminStyles.sideLabel}>
              可见性 / Visibility
            </h2>
            <ul className={adminStyles.sideList}>
              {(
                [
                  ["all", "全部日记", counts.total],
                  ["public", "公开", counts.public],
                  ["locked", "留锁（密码可看）", counts.locked],
                  ["private", "完全隐藏", counts.private],
                ] as const
              ).map(([key, label, count]) => {
                const active = modeFilter === key;
                return (
                  <li key={key}>
                    <button
                      type="button"
                      className={
                        active
                          ? `${adminStyles.sideLink} ${adminStyles.sideLinkCurrent}`
                          : adminStyles.sideLink
                      }
                      onClick={() => {
                        setModeFilter(key);
                        scrollTop();
                      }}
                    >
                      <span>{label}</span>
                      <span className={adminStyles.sideMeta}>
                        <span className={adminStyles.sideBadge}>({count})</span>
                        <span className={adminStyles.sideArrow} aria-hidden="true">
                          →
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>

          <hr className={adminStyles.sideDivider} />

          <section className={adminStyles.sideBlock} aria-labelledby="diary-year-heading">
            <h2 id="diary-year-heading" className={adminStyles.sideLabel}>
              年份 / Archives
            </h2>
            <ul className={adminStyles.sideList}>
              <li>
                <button
                  type="button"
                  className={
                    yearFilter === "all"
                      ? `${adminStyles.sideLink} ${adminStyles.sideLinkCurrent}`
                      : adminStyles.sideLink
                  }
                  onClick={() => {
                    setYearFilter("all");
                    scrollTop();
                  }}
                >
                  <span>全部年份</span>
                  <span className={adminStyles.sideMeta}>
                    <span className={adminStyles.sideBadge}>({counts.total})</span>
                    <span className={adminStyles.sideArrow} aria-hidden="true">
                      →
                    </span>
                  </span>
                </button>
              </li>
              {yearCounts.map(([y, count]) => {
                const active = yearFilter === y;
                return (
                  <li key={y}>
                    <button
                      type="button"
                      className={
                        active
                          ? `${adminStyles.sideLink} ${adminStyles.sideLinkCurrent}`
                          : adminStyles.sideLink
                      }
                      onClick={() => {
                        setYearFilter(y);
                        scrollTop();
                      }}
                    >
                      <span>{y}</span>
                      <span className={adminStyles.sideMeta}>
                        <span className={adminStyles.sideBadge}>({count})</span>
                        <span className={adminStyles.sideArrow} aria-hidden="true">
                          →
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>

          <hr className={adminStyles.sideDivider} />

          <section className={adminStyles.sideBlock} aria-labelledby="diary-links-heading">
            <h2 id="diary-links-heading" className={adminStyles.sideLabel}>
              跳转 / Links
            </h2>
            <ul className={adminStyles.sideList}>
              <li>
                <Link className={adminStyles.sideLink} href="/diary">
                  <span>查看前台日记本</span>
                  <span className={adminStyles.sideArrow} aria-hidden="true">
                    ↗
                  </span>
                </Link>
              </li>
              <li>
                <Link className={adminStyles.sideLink} href="/admin">
                  <span>返回站长后台</span>
                  <span className={adminStyles.sideArrow} aria-hidden="true">
                    →
                  </span>
                </Link>
              </li>
            </ul>
          </section>
        </aside>
      </div>
    </div>
  );
}

type EditorProps = {
  initial: DiaryEntry;
  draftVersion: string | null;
  onExit: (
    draft: DiaryEntry | null,
    draftVersion: string | null,
    saved?: DiaryEntry,
    deleted?: string,
    warning?: string,
  ) => void;
};

function Editor({ initial, draftVersion, onExit }: EditorProps) {
  const [entry, setEntry] = useState(initial);
  const [savedDraft, setSavedDraft] = useState(initial);
  const [preview, setPreview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [pad, setPad] = useState(Boolean(initial.ink));
  const [error, setError] = useState("");
  const [draftError, setDraftError] = useState("");
  const upload = useRef<HTMLInputElement>(null);
  const body = useRef<HTMLTextAreaElement>(null);
  const pending = useRef(Promise.resolve());
  const dirty = entry !== savedDraft;
  const hasDraft = Boolean(draftVersion) || entry !== initial;
  const version = useRef(draftVersion);

  async function autosave(next: DiaryEntry) {
    const query = version.current ? "?version=" + version.current : "";
    const result = await request<{ version: string }>(query, "PUT", next);
    version.current = result.version;
  }

  function patch(changes: Partial<DiaryEntry>) {
    setEntry((prev) => ({ ...prev, ...changes }));
    setError("");
    setDraftError("");
  }

  useEffect(() => {
    const node = body.current;
    if (!node) return;
    node.style.height = "auto";
    node.style.height = node.scrollHeight + "px";
  }, [entry.body, preview]);

  useEffect(() => {
    if (!dirty && !processing && !busy) return;
    function warn(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = true;
    }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [busy, dirty, processing]);

  // All writes to the single recovery slot are ordered, including discard and publish.
  useEffect(() => {
    if (!dirty || busy || draftError) return;
    const timeout = window.setTimeout(() => {
      pending.current = pending.current
        .then(async () => {
          await autosave(entry);
          setSavedDraft(entry);
        })
        .catch((reason) => setDraftError(message(reason)));
    }, 900);
    return () => window.clearTimeout(timeout);
  }, [entry, dirty, busy, draftError]);

  async function finish(action: "leave" | "save" | "discard" | "delete") {
    if (busy || processing) return;
    if (action === "discard" && !window.confirm("放弃未完成的草稿？原有日记会保留。")) return;
    if (action === "delete" && !window.confirm("永久删除这篇日记和当前草稿？")) return;
    if (action === "save") {
      if (!entry.date || !(entry.title.trim() || entry.body.trim() || entry.ink || entry.image)) {
        setError("请填写日期，并添加一些内容。");
        return;
      }
      if (
        entry.mode === "public" &&
        !window.confirm("确定公开这篇日记？所有访客都能看到正文和附件。")
      )
        return;
    }
    setBusy(true);
    setError("");
    try {
      await pending.current;
      if (action === "leave") {
        if (dirty) await autosave(entry);
        onExit(hasDraft ? entry : null, version.current);
        return;
      }
      let saved: DiaryEntry | undefined;
      if (action === "save")
        saved = (await request<{ entry: DiaryEntry }>("", "POST", entry)).entry;
      if (action === "delete")
        await request(
          "?id=" + encodeURIComponent(entry.id) + "&revision=" + entry.revision,
          "DELETE",
        );
      let warning = "";
      if (version.current) {
        try {
          await request("?draft=1&version=" + version.current, "DELETE");
        } catch (reason) {
          if (action === "discard") throw reason;
          warning = (saved ? "已保存" : "已删除") + "，但恢复草稿未清除。" + message(reason);
        }
      }
      onExit(null, null, saved, action === "delete" ? entry.id : undefined, warning);
    } catch (reason) {
      setError(message(reason));
      setBusy(false);
    }
  }

  async function addPhoto(file?: File) {
    if (!file || busy || processing) return;
    setProcessing(true);
    try {
      patch({ image: await compress(file) });
    } catch (reason) {
      setError(message(reason));
    } finally {
      setProcessing(false);
    }
  }

  if (preview)
    return (
      <section className={styles.wrap}>
        <header className={styles.nav}>
          <button onClick={() => setPreview(false)}>← 继续写</button>
          <span>预览 · {modes[entry.mode]}</span>
        </header>
        <DiaryArticle entry={entry} />
      </section>
    );

  return (
    <section
      className={styles.wrap}
      onPaste={(event) => {
        const file = event.clipboardData.files[0];
        if (file?.type.startsWith("image/")) {
          event.preventDefault();
          void addPhoto(file);
        }
      }}
    >
      <header className={styles.nav}>
        <button disabled={busy || processing} onClick={() => finish("leave")}>
          ← 日记本
        </button>
        <div className={styles.row}>
          <span role="status">
            {processing
              ? "正在处理图片…"
              : busy
                ? "正在保存…"
                : dirty
                  ? draftError
                    ? "草稿未保存"
                    : "正在存草稿…"
                  : hasDraft
                    ? "草稿已保存"
                    : ""}
          </span>
          <button
            className={styles.primary}
            disabled={busy || processing}
            onClick={() => finish("save")}
          >
            {entry.mode === "public" ? "公开发布" : "完成"}
          </button>
        </div>
      </header>
      {(error || draftError) && <p role="alert">{error || draftError}</p>}
      <fieldset disabled={busy} className={styles.paper}>
        <div className={styles.fields}>
          <input
            type="date"
            aria-label="日期"
            min="1000-01-01"
            max="9999-12-31"
            value={entry.date}
            onChange={(e) => patch({ date: e.target.value })}
          />
          <input
            aria-label="地点"
            placeholder="地点"
            value={entry.place}
            maxLength={60}
            onChange={(e) => patch({ place: e.target.value })}
          />
          <input
            aria-label="天气"
            list="diary-weather-presets"
            placeholder="天气（如：晴冷、初雪）"
            maxLength={20}
            value={entry.weather}
            onChange={(e) => patch({ weather: e.target.value })}
          />
          <datalist id="diary-weather-presets">
            {weatherPresets.map((value) => (
              <option key={value} value={value} />
            ))}
          </datalist>
        </div>
        <input
          className={styles.title}
          aria-label="标题"
          placeholder="标题（可不填）"
          maxLength={100}
          value={entry.title}
          onChange={(e) => patch({ title: e.target.value })}
        />
        <textarea
          ref={body}
          className={styles.text}
          aria-label="正文"
          maxLength={50000}
          placeholder="今天发生了什么……"
          value={entry.body}
          onChange={(e) => patch({ body: e.target.value })}
        />
        {entry.image && (
          <div className={styles.photo}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={entry.image} alt="日记配图" />
            <button
              className={styles.link}
              disabled={processing}
              onClick={() => patch({ image: null })}
            >
              移除图片
            </button>
          </div>
        )}
        {pad && <HandwritingPad value={entry.ink} onChange={(ink) => patch({ ink })} />}
        <div className={styles.toolbar}>
          <div className={styles.row}>
            <input
              type="file"
              hidden
              ref={upload}
              accept="image/png,image/jpeg,image/webp"
              onChange={(event) => {
                void addPhoto(event.target.files?.[0]);
                event.target.value = "";
              }}
            />
            <button
              className={styles.link}
              disabled={processing}
              onClick={() => upload.current?.click()}
            >
              {entry.image ? "换图" : "图片"}
            </button>
            <button className={styles.link} aria-expanded={pad} onClick={() => setPad(!pad)}>
              {pad ? "收起手写" : "手写"}
            </button>
            <button
              className={styles.link}
              disabled={processing}
              onClick={() => {
                setPreview(true);
                window.scrollTo(0, 0);
              }}
            >
              预览
            </button>
          </div>
          <select
            aria-label="可见性"
            value={entry.mode}
            onChange={(e) => patch({ mode: e.target.value as DiaryEntry["mode"] })}
          >
            {Object.entries(modes).map(([mode, label]) => (
              <option key={mode} value={mode}>
                {label}
              </option>
            ))}
          </select>
        </div>
        <div className={styles.secondary}>
          {hasDraft && (
            <button className={styles.link} disabled={processing} onClick={() => finish("discard")}>
              放弃草稿
            </button>
          )}
          {entry.id && (
            <button className={styles.link} disabled={processing} onClick={() => finish("delete")}>
              删除这篇
            </button>
          )}
        </div>
      </fieldset>
    </section>
  );
}
