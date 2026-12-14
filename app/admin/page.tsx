"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from "react";
import { Magnetic } from "@/components/Magnetic";
import { MorphAvatar, MorphName } from "@/components/MorphAvatar";
import { ReplyContent } from "@/components/ReplyContent";
import { UnderlineTabs } from "@/components/UnderlineTabs";
import adminStyles from "./AdminLayout.module.css";
import { buildReceiptUrl } from "@/lib/receipt-client";
import {
  parseReplyContent,
  type ReplyFontStyle,
  type ReplyInkData,
} from "@/lib/reply-format";
import { formatDateLabel } from "@/lib/supabase";
import type { FragmentItem, InboxMessage, SiteSettings } from "@/lib/types";

const HandwritingPad = dynamic(
  () => import("@/components/HandwritingPad").then((m) => m.HandwritingPad),
  {
    ssr: false,
    loading: () => <div className="ink-pad-loading">正在准备手写画板……</div>,
  },
);

async function requestAdmin<T>(path: string, init?: RequestInit): Promise<T> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 20000);
  try {
    const response = await fetch(path, { ...init, cache: "no-store", signal: controller.signal });
    if (!response.ok) {
      if (response.status === 401 && path === "/api/admin/login") {
        throw new Error("密码不对。");
      }
      throw new Error(`服务返回 HTTP ${response.status}。`);
    }
    return await response.json();
  } catch (error) {
    if (controller.signal.aborted) throw new Error("请求超时，请稍后重试。");
    if (error instanceof TypeError) throw new Error("连接中断，请检查网络后重试。");
    if (error instanceof SyntaxError) throw new Error("服务返回了无法识别的内容。");
    throw error;
  } finally {
    window.clearTimeout(timer);
  }
}

type AdminTab = "profile" | "fragments" | "inbox";
type InboxCategory = "pending" | "private" | "public";
type ReplyInputMode = "serif" | "hand" | "draw";

interface AdminDataResponse {
  authenticated: boolean;
  passwordConfigured: boolean;
  supabaseConfigured: boolean;
  settings?: SiteSettings;
  fragments?: FragmentItem[];
  inbox?: InboxMessage[];
}

export default function AdminPage() {
  const [loadError, setLoadError] = useState("");
  const [loading, setLoading] = useState(true);
  const [authenticated, setAuthenticated] = useState(false);
  const [passwordConfigured, setPasswordConfigured] = useState(true);
  const [supabaseConfigured, setSupabaseConfigured] = useState(true);
  const [activeTab, setActiveTab] = useState<AdminTab>("profile");

  // 密码登录表单
  const [password, setPassword] = useState("");
  const [loginFeedback, setLoginFeedback] = useState("");
  const [loginPending, setLoginPending] = useState(false);

  // 资料与此刻
  const [name, setName] = useState("Wincy");
  const [bio, setBio] = useState("");
  const [location, setLocation] = useState("");
  const [nowText, setNowText] = useState("");
  const [nowSuggestion, setNowSuggestion] = useState<string[] | null>(null);
  const [profileFeedback, setProfileFeedback] = useState("");
  const [profilePending, setProfilePending] = useState(false);

  // 碎碎念、AI 整理与草稿审核
  const [fragments, setFragments] = useState<FragmentItem[]>([]);
  const [draftEdits, setDraftEdits] = useState<Record<string, string>>({});
  const [newFragDate, setNewFragDate] = useState(() => formatDateLabel(new Date().toISOString()));
  const [newFragText, setNewFragText] = useState("");
  const [fragFeedback, setFragFeedback] = useState("");
  const [fragPending, setFragPending] = useState(false);

  const [syncPending, setSyncPending] = useState(false);
  const [syncFeedback, setSyncFeedback] = useState("AI 整理后的内容会先存为草稿，经你确认后才会公开。");
  const [showPastePanel, setShowPastePanel] = useState(false);
  const [pasteRawText, setPasteRawText] = useState("");

  // 收件箱
  const [inbox, setInbox] = useState<InboxMessage[]>([]);
  const [inboxCategory, setInboxCategory] = useState<InboxCategory>("pending");
  const [editingMsgId, setEditingMsgId] = useState<string | null>(null);
  const [captionOpen, setCaptionOpen] = useState<Record<string, boolean>>({});
  const [draftAnswers, setDraftAnswers] = useState<Record<string, string>>({});
  const [draftFonts, setDraftFonts] = useState<Record<string, ReplyFontStyle>>({});
  const [draftInks, setDraftInks] = useState<Record<string, ReplyInkData | null>>({});
  const [replyInputMode, setReplyInputMode] = useState<Record<string, ReplyInputMode>>({});
  const [inboxFeedback, setInboxFeedback] = useState<Record<string, string>>({});
  const [inboxBanner, setInboxBanner] = useState("");
  const didInitInboxCatRef = useRef(false);

  // 字体实验室与滚动吸顶状态
  const [fontLabOpen, setFontLabOpen] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);
  const [customFontName, setCustomFontName] = useState("");
  const [customFontFeedback, setCustomFontFeedback] = useState("");
  const [fontSampleText, setFontSampleText] = useState(
    "別讓我飛，將我溫柔豢養。今晚北京的风很轻，祝你早安。",
  );

  useEffect(() => {
    const onScroll = () => setIsScrolled(window.scrollY > 6);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const applyAdminSnapshot = useCallback((data: AdminDataResponse) => {
    if (data.settings) {
      setName(data.settings.name || "Wincy");
      setBio(data.settings.bio || "");
      setLocation(data.settings.location || "");
      setNowText((data.settings.nowLines || []).join("\n"));
      setNowSuggestion(data.settings.nowSuggestion ?? null);
    }
    if (Array.isArray(data.fragments)) {
      setFragments(data.fragments);
      const edits: Record<string, string> = {};
      for (const f of data.fragments) {
        if (f.status === "draft") {
          edits[f.id] = f.content;
        }
      }
      setDraftEdits(edits);
    }
    if (Array.isArray(data.inbox)) {
      setInbox(data.inbox);
      const ans: Record<string, string> = {};
      const fonts: Record<string, ReplyFontStyle> = {};
      const inks: Record<string, ReplyInkData | null> = {};
      const modes: Record<string, ReplyInputMode> = {};
      const captions: Record<string, boolean> = {};
      let pendingCount = 0;
      let privateCount = 0;

      for (const m of data.inbox) {
        const parsed = parseReplyContent(m.answer);
        ans[m.id] = parsed.text;
        fonts[m.id] = parsed.font;
        inks[m.id] = parsed.ink;
        modes[m.id] = parsed.ink ? "draw" : parsed.font === "hand" ? "hand" : "serif";
        captions[m.id] = Boolean(parsed.ink && parsed.text);
        if (!parsed.hasContent) pendingCount += 1;
        else if (!m.is_public) privateCount += 1;
      }
      setDraftAnswers(ans);
      setDraftFonts(fonts);
      setDraftInks(inks);
      setReplyInputMode(modes);
      setCaptionOpen(captions);

      if (!didInitInboxCatRef.current) {
        didInitInboxCatRef.current = true;
        setInboxCategory(
          pendingCount > 0 ? "pending" : privateCount > 0 ? "private" : "public",
        );
      }
    }
  }, []);

  const loadAdminData = useCallback(async (afterLogin = false) => {
    setLoadError("");
    try {
      const data = await requestAdmin<AdminDataResponse>("/api/admin/data");
      if (typeof data?.authenticated !== "boolean") throw new Error("后台响应格式异常。");
      if (data.authenticated) {
        applyAdminSnapshot(data);
      } else if (afterLogin) {
        setLoginFeedback("密码验证通过，但未保持登录。请用系统浏览器打开 HTTPS 地址并允许 Cookie。");
      }
      setAuthenticated(data.authenticated);
      setPasswordConfigured(data.passwordConfigured);
      setSupabaseConfigured(data.supabaseConfigured);
    } catch (error) {
      setLoadError("后台数据加载失败。" + (error instanceof Error ? error.message : ""));
    } finally {
      setLoading(false);
    }
  }, [applyAdminSnapshot]);

  useEffect(() => {
    // Discard legacy snapshots. Only show private data after checking the session.
    try {
      window.sessionStorage.removeItem("wincy_admin_cache_v1");
    } catch {
      // Storage may be disabled.
    }
    void loadAdminData();
  }, [loadAdminData]);

  async function handleLogin(e: FormEvent) {
    e.preventDefault();
    if (!password) {
      setLoginFeedback("请输入密码。");
      return;
    }

    setLoginPending(true);
    setLoginFeedback("验证中……");
    try {
      const result = await requestAdmin<{ ok: boolean }>("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      if (!result?.ok) throw new Error("登录响应格式异常。");
      setPassword("");
      setLoginFeedback("");
      setLoading(true);
      await loadAdminData(true);
    } catch (error) {
      setLoginFeedback("登录失败。" + (error instanceof Error ? error.message : "请稍后重试。"));
    } finally {
      setLoginPending(false);
    }
  }

  async function handleLogout() {
    setLoadError("");
    await fetch("/api/admin/logout", { method: "POST" });
    setAuthenticated(false);
  }

  async function handleSaveProfile(e: FormEvent) {
    e.preventDefault();
    const nowLines = nowText
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean);

    setProfilePending(true);
    setProfileFeedback("保存中……");
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, bio, location, nowLines }),
      });
      const json = (await res.json()) as { error?: string };
      if (res.ok) {
        setProfileFeedback("已更新，首页已同步生效。");
      } else {
        setProfileFeedback(json.error || "保存失败。");
      }
    } catch {
      setProfileFeedback("保存失败，请重试。");
    } finally {
      setProfilePending(false);
    }
  }

  async function handleApplyNowSuggestion() {
    if (!nowSuggestion || nowSuggestion.length === 0) return;
    setProfilePending(true);
    setProfileFeedback("应用中……");
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          bio,
          location,
          nowLines: nowSuggestion,
          clearSuggestion: true,
        }),
      });
      if (res.ok) {
        setNowText(nowSuggestion.join("\n"));
        setNowSuggestion(null);
        setProfileFeedback("已采用 AI 建议并更新首页。");
      } else {
        setProfileFeedback("更新失败，请重试。");
      }
    } finally {
      setProfilePending(false);
    }
  }

  async function handleDismissNowSuggestion() {
    await fetch("/api/admin/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ clearSuggestion: true }),
    });
    setNowSuggestion(null);
  }

  async function handleAddFragment(e: FormEvent) {
    e.preventDefault();
    const content = newFragText.trim();
    if (!content) return;

    setFragPending(true);
    setFragFeedback("发布中……");
    try {
      const res = await fetch("/api/admin/fragments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dateLabel: newFragDate, content }),
      });
      const json = (await res.json()) as { error?: string; fragment?: FragmentItem };
      if (!res.ok) {
        setFragFeedback(json.error || "发布失败。");
      } else {
        setNewFragText("");
        setFragFeedback("已发布。");
        if (json.fragment) {
          setFragments((prev) => [json.fragment!, ...prev]);
        } else {
          await loadAdminData();
        }
      }
    } catch {
      setFragFeedback("发布失败，请重试。");
    } finally {
      setFragPending(false);
    }
  }

  async function handlePublishDraft(item: FragmentItem) {
    const edited = (draftEdits[item.id] ?? item.content).trim();
    if (!edited) return;
    const prevFragments = fragments;
    setFragments((prev) =>
      prev.map((f) =>
        f.id === item.id
          ? { ...f, content: edited, status: "published", publishedAt: new Date().toISOString() }
          : f,
      ),
    );
    const res = await fetch("/api/admin/fragments", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: item.id, content: edited, status: "published" }),
    });
    if (!res.ok) {
      setFragments(prevFragments);
      await loadAdminData();
    }
  }

  async function handleUnpublishFragment(id: string) {
    const prevFragments = fragments;
    const target = fragments.find((f) => f.id === id);
    setFragments((prev) =>
      prev.map((f) => (f.id === id ? { ...f, status: "draft" } : f)),
    );
    if (target) {
      setDraftEdits((prev) => ({ ...prev, [id]: target.content }));
    }
    const res = await fetch("/api/admin/fragments", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, status: "draft" }),
    });
    if (!res.ok) {
      setFragments(prevFragments);
      await loadAdminData();
    }
  }

  async function handleDeleteFragment(id: string) {
    if (!confirm("确定删除这条内容？")) return;
    const prevFragments = fragments;
    setFragments((prev) => prev.filter((f) => f.id !== id));
    const res = await fetch(`/api/admin/fragments?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    if (!res.ok) {
      setFragments(prevFragments);
      await loadAdminData();
    }
  }

  async function handleSyncX(rawText?: string) {
    setSyncPending(true);
    setSyncFeedback(rawText ? "AI 正在整理你粘贴的动态……" : "正在拉取并用 AI 整理近期动态……");
    try {
      const res = await fetch("/api/sync-x", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(rawText ? { rawText } : {}),
      });
      const json = (await res.json()) as {
        synced?: number;
        hasNowSuggestion?: boolean;
        message?: string;
        error?: string;
      };
      if (!res.ok) {
        setSyncFeedback(json.error || "同步整理失败，请检查环境变量配置。");
      } else {
        const extra = json.hasNowSuggestion ? "（并生成了新的「此刻」建议）" : "";
        setSyncFeedback(
          json.message || `整理完成，新增 ${json.synced ?? 0} 条待审核草稿${extra}。`
        );
        if (rawText) {
          setPasteRawText("");
          setShowPastePanel(false);
        }
        await loadAdminData();
      }
    } catch {
      setSyncFeedback("同步请求失败，请稍后再试。");
    } finally {
      setSyncPending(false);
    }
  }

  async function handleLoadCustomFont(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setCustomFontFeedback("正在载入字体预览……");
    try {
      const buffer = await file.arrayBuffer();
      const face = new FontFace("WincyCustomHand", buffer);
      await face.load();
      document.fonts.add(face);
      setCustomFontName(file.name);
      setCustomFontFeedback(
        "已在本浏览器实时加载该字体！下方「硬笔体打字」会立刻用你的字体显示；若满意，重命名为 wincy-hand.woff2 放进 public/fonts/ 即可全站永久生效。",
      );
    } catch {
      setCustomFontFeedback("字体文件读取失败，请确认是有效的 .ttf / .otf / .woff / .woff2 文件。");
    }
  }

  function handleCancelEdit(msg: InboxMessage) {
    const parsed = parseReplyContent(msg.answer);
    setDraftAnswers((prev) => ({ ...prev, [msg.id]: parsed.text }));
    setDraftFonts((prev) => ({ ...prev, [msg.id]: parsed.font }));
    setDraftInks((prev) => ({ ...prev, [msg.id]: parsed.ink }));
    setReplyInputMode((prev) => ({
      ...prev,
      [msg.id]: parsed.ink ? "draw" : parsed.font === "hand" ? "hand" : "serif",
    }));
    setCaptionOpen((prev) => ({ ...prev, [msg.id]: Boolean(parsed.ink && parsed.text) }));
    setInboxFeedback((prev) => ({ ...prev, [msg.id]: "" }));
    setEditingMsgId(null);
  }

  async function handleSaveReply(msg: InboxMessage, targetPublic: boolean, forceClear = false) {
    const answerText = forceClear ? "" : (draftAnswers[msg.id] || "").trim();
    const mode = replyInputMode[msg.id] || "serif";
    const activeFont: ReplyFontStyle = forceClear
      ? "serif"
      : mode === "hand"
        ? "hand"
        : mode === "serif"
          ? "serif"
          : draftFonts[msg.id] || "serif";
    const inkData = forceClear ? null : mode === "draw" ? (draftInks[msg.id] ?? null) : null;
    const hasReplyContent = Boolean(answerText || (inkData && inkData.paths.length > 0));

    if (!forceClear && !hasReplyContent) {
      setInboxFeedback((prev) => ({ ...prev, [msg.id]: "请先写下文字或手写内容。" }));
      return;
    }

    setInboxFeedback((prev) => ({ ...prev, [msg.id]: "保存中……" }));
    try {
      const res = await fetch("/api/admin/messages", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: msg.id,
          answer: answerText,
          font: activeFont,
          ink: inkData,
          isPublic: forceClear ? false : targetPublic,
        }),
      });
      const json = (await res.json()) as {
        error?: string;
        isPublic?: boolean;
        answer?: string | null;
        answeredAt?: string | null;
        receiptToken?: string;
      };
      if (res.ok) {
        const nextIsPublic = Boolean(json.isPublic);
        const nextAnswer = json.answer ?? null;
        setInbox((prev) =>
          prev.map((m) =>
            m.id === msg.id
              ? {
                  ...m,
                  answer: nextAnswer,
                  is_public: nextIsPublic,
                  answered_at: json.answeredAt ?? null,
                  receipt_token: json.receiptToken || m.receipt_token,
                }
              : m,
          ),
        );
        if (forceClear) {
          setDraftAnswers((prev) => ({ ...prev, [msg.id]: "" }));
          setDraftFonts((prev) => ({ ...prev, [msg.id]: "serif" }));
          setDraftInks((prev) => ({ ...prev, [msg.id]: null }));
          setReplyInputMode((prev) => ({ ...prev, [msg.id]: "serif" }));
          setCaptionOpen((prev) => ({ ...prev, [msg.id]: false }));
        }
        setEditingMsgId((prev) => (prev === msg.id ? null : prev));
        setInboxFeedback((prev) => ({ ...prev, [msg.id]: "" }));
        setInboxBanner(
          !nextAnswer
            ? "已清空该条回复，已移回「待回复」。"
            : nextIsPublic
              ? "已发布公开回信（展示在提问箱「公开回信」）。"
              : "已发送私密回信（仅来信者在「私密回信」可见）。",
        );
      } else {
        setInboxFeedback((prev) => ({
          ...prev,
          [msg.id]: json.error || "保存失败。",
        }));
      }
    } catch {
      setInboxFeedback((prev) => ({ ...prev, [msg.id]: "保存失败，请重试。" }));
    }
  }

  async function handleCopyReceiptLink(msg: InboxMessage) {
    if (!msg.receipt_token) return;
    try {
      await navigator.clipboard.writeText(buildReceiptUrl(msg.receipt_token));
      setInboxFeedback((prev) => ({
        ...prev,
        [msg.id]: "已复制该来信的私密查看链接。",
      }));
    } catch {
      setInboxFeedback((prev) => ({
        ...prev,
        [msg.id]: "复制失败，请检查浏览器剪贴板权限。",
      }));
    }
  }

  async function handleDeleteMessage(id: string) {
    if (!confirm("确定删除这条来信？")) return;
    const prevInbox = inbox;
    setInbox((prev) => prev.filter((m) => m.id !== id));
    if (editingMsgId === id) setEditingMsgId(null);
    const res = await fetch(`/api/admin/messages?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    if (!res.ok) {
      setInbox(prevInbox);
      await loadAdminData();
    }
  }

  const draftFragments = fragments.filter((f) => f.status === "draft");
  const publishedFragments = fragments.filter((f) => f.status !== "draft");
  const pendingInbox = inbox.filter((m) => !parseReplyContent(m.answer).hasContent);
  const privateInbox = inbox.filter(
    (m) => parseReplyContent(m.answer).hasContent && !m.is_public,
  );
  const publicInbox = inbox.filter(
    (m) => parseReplyContent(m.answer).hasContent && m.is_public,
  );
  const unreadCount = pendingInbox.length;
  const visibleInbox =
    inboxCategory === "pending"
      ? pendingInbox
      : inboxCategory === "private"
        ? privateInbox
        : publicInbox;

  // 未登录 / 加载中 / 未配置密码：保持极简单栏居中
  if (loading || !passwordConfigured || !authenticated) {
    return (
      <section className="view" aria-label="站长后台">
        <div className="subpage">
          <header className={`subpage-sticky ${isScrolled ? "is-scrolled" : ""}`}>
            <div className="subpage-top">
              <Link className="back-btn" prefetch={false} href="/">
                ← 返回主页
              </Link>
              <h1 className="subpage-title">站长后台</h1>
              <span />
            </div>
          </header>

          {loadError && (
            <div className="admin-notice" role="alert">
              <p>{loadError}</p>
              <button
                className="admin-btn-outline"
                type="button"
                onClick={() => {
                  setLoading(true);
                  void loadAdminData();
                }}
              >
                重新加载
              </button>
            </div>
          )}

          {loading ? (
            <p className="admin-empty">正在读取状态……</p>
          ) : loadError ? null : !passwordConfigured ? (
            <div className="admin-notice">
              <p>
                服务端尚未设置 <code>ADMIN_PASSWORD</code> 环境变量。
              </p>
              <p>请在 Vercel 环境变量（或本地 <code>.env.local</code>）中配置后台密码后刷新页面。</p>
            </div>
          ) : (
            <form className="admin-panel" onSubmit={handleLogin}>
              <p className="ask-intro">输入密码以进入日记本后台。</p>
              <label className="field">
                <span className="field-label">访问密码</span>
                <input
                  className="field-input"
                  type="password"
                  autoComplete="current-password"
                  enterKeyHint="go"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="请输入密码"
                />
              </label>
              <div className="admin-row">
                <span className="note-feedback" role="status" style={{ margin: 0 }}>
                  {loginFeedback}
                </span>
                <button className="admin-btn" type="submit" disabled={loginPending}>
                  进入
                </button>
              </div>
            </form>
          )}
        </div>
      </section>
    );
  }

  const adminNavItems: Array<{ key: AdminTab; label: string; badge?: string }> = [
    {
      key: "profile",
      label: "资料与此刻",
      badge: nowSuggestion ? "新建议" : undefined,
    },
    {
      key: "fragments",
      label: "碎碎念",
      badge: draftFragments.length > 0 ? `草稿 ${draftFragments.length}` : `${publishedFragments.length}`,
    },
    {
      key: "inbox",
      label: "收件箱",
      badge: unreadCount > 0 ? `待回 ${unreadCount}` : `${inbox.length}`,
    },
  ];

  return (
    <div className={`split-page ${adminStyles.wrapper}`} aria-label="站长后台">
      <div className={adminStyles.layout}>
        {/* 左栏：固定头部 + 独立滚动工作区 */}
        <div className={adminStyles.main}>
          <div className={adminStyles.mainFixed}>
            <div className={adminStyles.topBar}>
              <Magnetic strength={4}>
                <Link className={adminStyles.backHome} prefetch={false} href="/">
                  ← 返回主页 / Home
                </Link>
              </Magnetic>
              <div className={adminStyles.mobileOnly}>
                <Link className={adminStyles.backHome} prefetch={false} href="/admin/diary">
                  管理日记 →
                </Link>
              </div>
            </div>

            <header className={adminStyles.header}>
              <MorphAvatar className={adminStyles.avatar} alt={name || "Wincy"} />
              <div className={adminStyles.identity}>
                <MorphName className={adminStyles.siteName}>{name || "Wincy"}</MorphName>
                <p className={adminStyles.subtitle}>
                  站长后台 / Admin —{" "}
                  {activeTab === "profile"
                    ? "资料与此刻"
                    : activeTab === "fragments"
                      ? "碎碎念管理"
                      : "匿名收件箱"}
                </p>
              </div>
            </header>

            <hr className={adminStyles.divider} />

            {/* 移动端顶部 Tab 切换（PC 端移至右栏） */}
            <div className={adminStyles.mobileOnly}>
              <div className="admin-nav">
                <UnderlineTabs
                  ariaLabel="后台模块切换"
                  value={activeTab}
                  onChange={(nextTab) => {
                    setActiveTab(nextTab);
                    setEditingMsgId(null);
                  }}
                  options={[
                    {
                      key: "profile",
                      label: `资料与此刻${nowSuggestion ? " · 新建议" : ""}`,
                    },
                    {
                      key: "fragments",
                      label: `碎碎念${draftFragments.length > 0 ? ` (草稿 ${draftFragments.length})` : ""}`,
                    },
                    {
                      key: "inbox",
                      label: `收件箱${unreadCount > 0 ? ` (${unreadCount})` : ""}`,
                    },
                  ]}
                />
                <button className="back-btn" type="button" onClick={handleLogout}>
                  退出
                </button>
              </div>
            </div>

            {activeTab === "inbox" ? (
              <div className={adminStyles.subnavBar}>
                <div className="inbox-subnav">
                  <UnderlineTabs
                    ariaLabel="收件箱分类"
                    value={inboxCategory}
                    onChange={(cat) => {
                      setInboxCategory(cat);
                      setEditingMsgId(null);
                      setInboxBanner("");
                    }}
                    options={[
                      {
                        key: "pending",
                        label: (
                          <>
                            待回复 <span className="inbox-count">({pendingInbox.length})</span>
                          </>
                        ),
                      },
                      {
                        key: "private",
                        label: (
                          <>
                            私密回信 <span className="inbox-count">({privateInbox.length})</span>
                          </>
                        ),
                      },
                      {
                        key: "public",
                        label: (
                          <>
                            公开回信 <span className="inbox-count">({publicInbox.length})</span>
                          </>
                        ),
                      },
                    ]}
                  />
                  <button
                    type="button"
                    className="admin-btn-ghost"
                    onClick={() => setFontLabOpen((prev) => !prev)}
                  >
                    {fontLabOpen ? "收起字库试打" : "字库试打"}
                  </button>
                </div>
              </div>
            ) : null}
          </div>

          <div className={adminStyles.scrollArea}>
            {loadError && (
              <div className="admin-notice" role="alert">
                <p>{loadError}</p>
                <button
                  className="admin-btn-outline"
                  type="button"
                  onClick={() => void loadAdminData()}
                >
                  重新加载
                </button>
              </div>
            )}

            {!supabaseConfigured && (
              <div className="admin-notice" style={{ marginBottom: 24 }}>
                <p>
                  尚未配置 Supabase（<code>NEXT_PUBLIC_SUPABASE_URL</code> 与{" "}
                  <code>SUPABASE_SERVICE_ROLE_KEY</code>），目前仅展示默认内容。
                </p>
              </div>
            )}

            <div key={activeTab} className="tab-stage">

            {activeTab === "profile" && (
              <div className="admin-tab-panel">
                {nowSuggestion && nowSuggestion.length > 0 && (
                  <div className="admin-box">
                    <p className="admin-box-title">AI 根据近期动态草拟的「此刻 / Now」建议</p>
                    <div className="now-list" style={{ gap: 6 }}>
                      {nowSuggestion.map((line, i) => (
                        <p key={i} style={{ fontSize: 15 }}>
                          {line}
                        </p>
                      ))}
                    </div>
                    <div className="admin-actions-inline">
                      <button
                        type="button"
                        className="admin-btn"
                        disabled={profilePending}
                        onClick={handleApplyNowSuggestion}
                      >
                        采用并保存
                      </button>
                      <button
                        type="button"
                        className="admin-btn-ghost"
                        onClick={handleDismissNowSuggestion}
                      >
                        忽略
                      </button>
                    </div>
                  </div>
                )}

                <form className="admin-tab-panel" onSubmit={handleSaveProfile}>
                  <label className="field">
                    <span className="field-label">显示名</span>
                    <input
                      className="field-input"
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                    />
                  </label>
                  <label className="field">
                    <span className="field-label">个性签名</span>
                    <input
                      className="field-input"
                      type="text"
                      required
                      value={bio}
                      onChange={(e) => setBio(e.target.value)}
                    />
                  </label>
                  <label className="field">
                    <span className="field-label">位置与状态</span>
                    <input
                      className="field-input"
                      type="text"
                      required
                      value={location}
                      onChange={(e) => setLocation(e.target.value)}
                    />
                  </label>
                  <label className="field">
                    <span className="field-label">此刻 / Now（每行一句）</span>
                    <textarea
                      className="ask-textarea"
                      rows={4}
                      required
                      value={nowText}
                      onChange={(e) => setNowText(e.target.value)}
                    />
                  </label>
                  <div className="admin-row">
                    <span className="note-feedback" role="status" style={{ margin: 0 }}>
                      {profileFeedback}
                    </span>
                    <button className="admin-btn" type="submit" disabled={profilePending}>
                      保存更改
                    </button>
                  </div>
                </form>
              </div>
            )}

            {activeTab === "fragments" && (
              <div className="admin-tab-panel">
                <div className="admin-sync-bar">
                  <span className="note-feedback" role="status" style={{ margin: 0 }}>
                    {syncFeedback}
                  </span>
                  <div className="admin-actions-inline">
                    <button
                      className="admin-btn-outline"
                      type="button"
                      onClick={() => setShowPastePanel((v) => !v)}
                    >
                      {showPastePanel ? "收起粘贴" : "粘贴让 AI 整理"}
                    </button>
                    <button
                      className="admin-btn-outline"
                      type="button"
                      disabled={syncPending}
                      onClick={() => handleSyncX()}
                    >
                      AI 同步 X
                    </button>
                  </div>
                </div>

                {showPastePanel && (
                  <div className="admin-box">
                    <p className="admin-box-title">
                      粘贴最近几条推文或碎碎念（不同条之间空一行），AI 会自动过滤隐私并整理成草稿：
                    </p>
                    <textarea
                      className="ask-textarea"
                      rows={5}
                      value={pasteRawText}
                      onChange={(e) => setPasteRawText(e.target.value)}
                      placeholder="粘贴近期动态文本……"
                    />
                    <div className="admin-row">
                      <span className="field-label">整理后会先存入下方「待审核草稿」</span>
                      <button
                        type="button"
                        className="admin-btn"
                        disabled={syncPending || !pasteRawText.trim()}
                        onClick={() => handleSyncX(pasteRawText)}
                      >
                        开始整理
                      </button>
                    </div>
                  </div>
                )}

                {draftFragments.length > 0 && (
                  <div>
                    <h2 className="admin-section-heading">
                      待审核草稿 ({draftFragments.length}) · 确认前不会公开
                    </h2>
                    <ul className="admin-list">
                      {draftFragments.map((item) => (
                        <li key={item.id} className="admin-list-item">
                          <div className="admin-item-head">
                            <span>
                              {item.dateLabel}
                              {item.tag ? ` · ${item.tag}` : ""}
                              {item.source === "ai_digest" ? " · AI 周记" : " · X 精选"}
                            </span>
                            <button
                              type="button"
                              className="admin-btn-ghost"
                              onClick={() => handleDeleteFragment(item.id)}
                            >
                              丢弃
                            </button>
                          </div>
                          <textarea
                            className="ask-textarea"
                            rows={3}
                            value={draftEdits[item.id] ?? item.content}
                            onChange={(e) =>
                              setDraftEdits((prev) => ({ ...prev, [item.id]: e.target.value }))
                            }
                          />
                          <div className="admin-row">
                            <span className="field-label">可直接微调文字后再发布</span>
                            <button
                              type="button"
                              className="admin-btn"
                              onClick={() => handlePublishDraft(item)}
                            >
                              发布到归档
                            </button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                <form className="admin-subform" onSubmit={handleAddFragment}>
                  <label className="field" style={{ maxWidth: 140 }}>
                    <span className="field-label">日期</span>
                    <input
                      className="field-input"
                      type="text"
                      required
                      value={newFragDate}
                      onChange={(e) => setNewFragDate(e.target.value)}
                      placeholder="2026.12.10"
                    />
                  </label>
                  <label className="field">
                    <span className="field-label">手动写一条新的碎碎念（直接公开）</span>
                    <textarea
                      className="ask-textarea"
                      rows={3}
                      required
                      value={newFragText}
                      onChange={(e) => setNewFragText(e.target.value)}
                      placeholder="记下此刻想说的话……"
                    />
                  </label>
                  <div className="admin-row">
                    <span className="note-feedback" role="status" style={{ margin: 0 }}>
                      {fragFeedback}
                    </span>
                    <button className="admin-btn" type="submit" disabled={fragPending}>
                      发布
                    </button>
                  </div>
                </form>

                <div>
                  <h2 className="admin-section-heading">已公开归档 ({publishedFragments.length})</h2>
                  <ul className="admin-list">
                    {publishedFragments.length === 0 ? (
                      <li className="admin-empty">暂无已公开的碎碎念。</li>
                    ) : (
                      publishedFragments.map((item) => (
                        <li key={item.id} className="admin-list-item">
                          <div className="admin-item-head">
                            <span>
                              {item.dateLabel}
                              {item.tag ? ` · ${item.tag}` : ""}
                            </span>
                            <div className="admin-actions-inline">
                              <button
                                type="button"
                                className="admin-btn-ghost"
                                onClick={() => handleUnpublishFragment(item.id)}
                              >
                                转回草稿
                              </button>
                              <button
                                type="button"
                                className="admin-btn-ghost"
                                onClick={() => handleDeleteFragment(item.id)}
                              >
                                删除
                              </button>
                            </div>
                          </div>
                          <p className="fragment-text">{item.content}</p>
                        </li>
                      ))
                    )}
                  </ul>
                </div>
              </div>
            )}

            {activeTab === "inbox" && (
              <div className="admin-tab-panel">
                <div
                  className={`collapsible-drawer ${fontLabOpen ? "is-open" : ""}`}
                  aria-hidden={!fontLabOpen}
                >
                  <div className="collapsible-inner">
                    <div className="font-lab-box">
                      <div className="font-lab-head">
                        <span className="admin-box-title">
                          硬笔字体实验室{customFontName ? ` · 当前试打：${customFontName}` : ""}
                        </span>
                      </div>
                      <p className="font-lab-desc">
                        用「手迹造字 / 字由造字 / Calligraphr」导出 <code>.ttf</code> 或 <code>.woff2</code> 后，点下方即可实时试打；满意后重命名为 <code>wincy-hand.woff2</code> 放进 <code>public/fonts/</code> 就能全站生效。
                      </p>
                      <div className="admin-actions-inline">
                        <label className="font-lab-file-label">
                          <span>选择本地字体文件（.ttf / .otf / .woff2）</span>
                          <input
                            className="font-lab-file-input"
                            type="file"
                            accept=".ttf,.otf,.woff,.woff2"
                            tabIndex={fontLabOpen ? undefined : -1}
                            onChange={(e) => void handleLoadCustomFont(e)}
                          />
                        </label>
                      </div>
                      <input
                        className="font-lab-preview is-hand-font"
                        type="text"
                        value={fontSampleText}
                        tabIndex={fontLabOpen ? undefined : -1}
                        onChange={(e) => setFontSampleText(e.target.value)}
                        aria-label="硬笔字体实时预览输入框"
                      />
                      {customFontFeedback ? (
                        <p className="note-feedback" style={{ margin: 0 }}>
                          {customFontFeedback}
                        </p>
                      ) : null}
                    </div>
                  </div>
                </div>

                {inboxBanner ? (
                  <p className="inbox-banner" role="status" aria-live="polite">
                    <span>{inboxBanner}</span>
                    <button
                      type="button"
                      className="admin-btn-ghost"
                      onClick={() => setInboxBanner("")}
                    >
                      知道了
                    </button>
                  </p>
                ) : null}

                <div key={inboxCategory} className="subtab-stage">
                  {visibleInbox.length === 0 ? (
                    <p className="admin-empty">
                      {inboxCategory === "pending"
                        ? "没有待回复的来信。"
                        : inboxCategory === "private"
                          ? "还没有私密回信。"
                          : "还没有公开回信。"}
                    </p>
                  ) : (
                    <ul className="inbox-card-list">
                      {visibleInbox.map((msg) => {
                        const mode = replyInputMode[msg.id] || "serif";
                        const currentInk = draftInks[msg.id] ?? null;
                        const hasExistingReply = parseReplyContent(msg.answer).hasContent;
                        const isEditing = editingMsgId === msg.id;
                        const showEditor = !hasExistingReply || isEditing;
                        const showCaptionInput = Boolean(
                          captionOpen[msg.id] || (draftAnswers[msg.id] || "").length > 0,
                        );

                        return (
                          <li
                            key={msg.id}
                            className={`inbox-card ${showEditor ? "is-editing" : ""}`}
                          >
                            <div className="inbox-card-head">
                              <span className="inbox-card-meta">
                                {formatDateLabel(msg.created_at)} ·{" "}
                                {msg.diary_date ? (
                                  msg.diary_id ? (
                                    <Link className="back-btn" prefetch={false} href={`/admin/diary?view=${msg.diary_id}`}>
                                      日记回信 · {msg.diary_date} ↗
                                    </Link>
                                  ) : `日记回信 · ${msg.diary_date}（原文已删除）`
                                ) : msg.source === "ask" ? "提问箱" : "首页留字"}
                              </span>
                              <div className="admin-actions-inline">
                                {msg.receipt_token ? (
                                  <button
                                    type="button"
                                    className="admin-btn-ghost"
                                    onClick={() => void handleCopyReceiptLink(msg)}
                                  >
                                    复制链接
                                  </button>
                                ) : null}
                                {hasExistingReply && !isEditing ? (
                                  <button
                                    type="button"
                                    className="admin-btn-ghost"
                                    onClick={() => {
                                      setInboxFeedback((prev) => ({ ...prev, [msg.id]: "" }));
                                      setEditingMsgId(msg.id);
                                    }}
                                  >
                                    编辑
                                  </button>
                                ) : null}
                                <button
                                  type="button"
                                  className="admin-btn-ghost"
                                  onClick={() => void handleDeleteMessage(msg.id)}
                                >
                                  删除
                                </button>
                              </div>
                            </div>

                            <p className="inbox-question">{msg.content}</p>

                            {!showEditor && msg.answer ? (
                              <div className="inbox-reply-preview">
                                <ReplyContent answer={msg.answer} />
                              </div>
                            ) : null}

                            {showEditor ? (
                              <div className="inbox-editor">
                                <div className="editor-style-bar">
                                  <UnderlineTabs
                                    size="sm"
                                    ariaLabel="回复方式"
                                    value={mode}
                                    onChange={(key) => {
                                      setReplyInputMode((prev) => ({ ...prev, [msg.id]: key }));
                                      if (key === "serif" || key === "hand") {
                                        setDraftFonts((prev) => ({ ...prev, [msg.id]: key }));
                                      }
                                    }}
                                    options={[
                                      { key: "serif", label: "宋体打字" },
                                      { key: "hand", label: "硬笔字库" },
                                      { key: "draw", label: "亲笔手写" },
                                    ]}
                                  />
                                  {isEditing ? (
                                    <button
                                      type="button"
                                      className="admin-btn-ghost"
                                      onClick={() => handleCancelEdit(msg)}
                                    >
                                      收起
                                    </button>
                                  ) : null}
                                </div>

                              {mode === "draw" ? (
                                <div className="editor-draw-area">
                                  <HandwritingPad
                                    value={currentInk}
                                    onChange={(nextInk) =>
                                      setDraftInks((prev) => ({ ...prev, [msg.id]: nextInk }))
                                    }
                                  />
                                  {showCaptionInput ? (
                                    <input
                                      className="editor-caption-input"
                                      type="text"
                                      value={draftAnswers[msg.id] || ""}
                                      onChange={(e) =>
                                        setDraftAnswers((prev) => ({
                                          ...prev,
                                          [msg.id]: e.target.value,
                                        }))
                                      }
                                      placeholder="附加一句文字说明（选填）……"
                                    />
                                  ) : (
                                    <button
                                      type="button"
                                      className="admin-btn-ghost"
                                      style={{ alignSelf: "flex-start" }}
                                      onClick={() =>
                                        setCaptionOpen((prev) => ({ ...prev, [msg.id]: true }))
                                      }
                                    >
                                      + 附文字说明
                                    </button>
                                  )}
                                </div>
                              ) : (
                                <textarea
                                  className={`editor-textarea ${mode === "hand" ? "is-hand-font" : ""}`}
                                  rows={3}
                                  value={draftAnswers[msg.id] || ""}
                                  onChange={(e) =>
                                    setDraftAnswers((prev) => ({
                                      ...prev,
                                      [msg.id]: e.target.value,
                                    }))
                                  }
                                  placeholder={
                                    mode === "hand"
                                      ? "用硬笔字体写下回复……"
                                      : "写下给对方的回复……"
                                  }
                                />
                              )}

                              <div className="editor-footer">
                                {!hasExistingReply ? (
                                  <>
                                    <span className="editor-hint">回信后自动归入对应分类</span>
                                    <div className="admin-actions-inline">
                                      {!msg.diary_date && (
                                        <button
                                          type="button"
                                          className="admin-btn-outline-strong"
                                          onClick={() => void handleSaveReply(msg, true)}
                                        >
                                          公开回信
                                        </button>
                                      )}
                                      <button
                                        type="button"
                                        className="admin-btn"
                                        onClick={() => void handleSaveReply(msg, false)}
                                      >
                                        私密回信
                                      </button>
                                    </div>
                                  </>
                                ) : (
                                  <>
                                    <div className="admin-actions-inline">
                                      {!msg.diary_date && (
                                        <button
                                          type="button"
                                          className="admin-btn-outline"
                                          onClick={() => void handleSaveReply(msg, !msg.is_public)}
                                        >
                                          {msg.is_public ? "转为私密回信" : "转为公开回信"}
                                        </button>
                                      )}
                                      <button
                                        type="button"
                                        className="admin-btn-ghost"
                                        onClick={() => void handleSaveReply(msg, false, true)}
                                      >
                                        清空回复
                                      </button>
                                    </div>
                                    <div className="admin-actions-inline">
                                      <button
                                        type="button"
                                        className="admin-btn-ghost"
                                        onClick={() => handleCancelEdit(msg)}
                                      >
                                        取消
                                      </button>
                                      <button
                                        type="button"
                                        className="admin-btn"
                                        onClick={() => void handleSaveReply(msg, msg.is_public)}
                                      >
                                        {msg.is_public ? "保存公开回信" : "保存私密回信"}
                                      </button>
                                    </div>
                                  </>
                                )}
                              </div>
                            </div>
                          ) : null}

                          {inboxFeedback[msg.id] ? (
                            <p className="note-feedback" style={{ margin: 0 }}>
                              {inboxFeedback[msg.id]}
                            </p>
                          ) : null}
                        </li>
                      );
                    })}
                  </ul>
                )}
                </div>
              </div>
            )}
            </div>
          </div>
        </div>

        {/* 右栏：PC 端固定导航与快捷入口 */}
        <aside className={adminStyles.sidebar} aria-label="后台侧边栏">
          <section className={adminStyles.sideBlock} aria-labelledby="admin-modules-heading">
            <h2 id="admin-modules-heading" className={adminStyles.sideLabel}>
              模块 / Modules
            </h2>
            <ul className={adminStyles.sideList}>
              {adminNavItems.map((item) => {
                const isCurrent = activeTab === item.key;
                return (
                  <li key={item.key}>
                    <button
                      type="button"
                      className={
                        isCurrent
                          ? `${adminStyles.sideLink} ${adminStyles.sideLinkCurrent}`
                          : adminStyles.sideLink
                      }
                      aria-current={isCurrent ? "page" : undefined}
                      onClick={() => {
                        setActiveTab(item.key);
                        setEditingMsgId(null);
                      }}
                    >
                      <span>{item.label}</span>
                      <span className={adminStyles.sideMeta}>
                        {item.badge ? (
                          <span className={adminStyles.sideBadge}>{item.badge}</span>
                        ) : null}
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

          <section className={adminStyles.sideBlock} aria-labelledby="admin-shortcuts-heading">
            <h2 id="admin-shortcuts-heading" className={adminStyles.sideLabel}>
              日记 / Diary
            </h2>
            <ul className={adminStyles.sideList}>
              <li>
                <Link className={adminStyles.sideLink} prefetch={false} href="/admin/diary">
                  <span>管理日记</span>
                  <span className={adminStyles.sideArrow} aria-hidden="true">
                    →
                  </span>
                </Link>
              </li>
              <li>
                <Link className={adminStyles.sideLink} prefetch={false} href="/admin/diary?new=1">
                  <span>写一篇新日记</span>
                  <span className={adminStyles.sideArrow} aria-hidden="true">
                    →
                  </span>
                </Link>
              </li>
              <li>
                <Link className={adminStyles.sideLink} prefetch={false} href="/diary">
                  <span>前台日记本</span>
                  <span className={adminStyles.sideArrow} aria-hidden="true">
                    ↗
                  </span>
                </Link>
              </li>
            </ul>
          </section>

          <hr className={adminStyles.sideDivider} />

          <div className={adminStyles.sideStats}>
            <p>已发碎碎念 {publishedFragments.length} 条</p>
            <p>待回复来信 {pendingInbox.length} 封</p>
            <p>已公开回信 {publicInbox.length} 封</p>
          </div>

          <hr className={adminStyles.sideDivider} />

          <Magnetic strength={3}>
            <button
              className={adminStyles.logoutBtn}
              type="button"
              onClick={handleLogout}
            >
              退出登录 →
            </button>
          </Magnetic>
        </aside>
      </div>
    </div>
  );
}
