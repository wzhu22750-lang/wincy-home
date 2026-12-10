"use client";

import Link from "next/link";
import {
  useCallback,
  useEffect,
  useState,
  type ChangeEvent,
  type FormEvent,
} from "react";
import { HandwritingPad } from "@/components/HandwritingPad";
import { buildReceiptUrl } from "@/lib/receipt-client";
import {
  parseReplyContent,
  type ReplyFontStyle,
  type ReplyInkData,
} from "@/lib/reply-format";
import { formatDateLabel } from "@/lib/supabase";
import type { FragmentItem, InboxMessage, SiteSettings } from "@/lib/types";

type AdminTab = "profile" | "fragments" | "inbox";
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
  const [draftAnswers, setDraftAnswers] = useState<Record<string, string>>({});
  const [draftFonts, setDraftFonts] = useState<Record<string, ReplyFontStyle>>({});
  const [draftInks, setDraftInks] = useState<Record<string, ReplyInkData | null>>({});
  const [replyInputMode, setReplyInputMode] = useState<Record<string, ReplyInputMode>>({});
  const [draftPublic, setDraftPublic] = useState<Record<string, boolean>>({});
  const [inboxFeedback, setInboxFeedback] = useState<Record<string, string>>({});

  // 硬笔字体实验室
  const [fontLabOpen, setFontLabOpen] = useState(false);
  const [customFontName, setCustomFontName] = useState("");
  const [customFontFeedback, setCustomFontFeedback] = useState("");
  const [fontSampleText, setFontSampleText] = useState(
    "別讓我飛，將我溫柔豢養。今晚北京的风很轻，祝你早安。",
  );

  const loadAdminData = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/data", { cache: "no-store" });
      const data = (await res.json()) as AdminDataResponse;
      setAuthenticated(Boolean(data.authenticated));
      setPasswordConfigured(Boolean(data.passwordConfigured));
      setSupabaseConfigured(Boolean(data.supabaseConfigured));

      if (data.authenticated) {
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
          const pub: Record<string, boolean> = {};
          for (const m of data.inbox) {
            const parsed = parseReplyContent(m.answer);
            ans[m.id] = parsed.text;
            fonts[m.id] = parsed.font;
            inks[m.id] = parsed.ink;
            modes[m.id] = parsed.ink ? "draw" : parsed.font === "hand" ? "hand" : "serif";
            pub[m.id] = Boolean(m.is_public);
          }
          setDraftAnswers(ans);
          setDraftFonts(fonts);
          setDraftInks(inks);
          setReplyInputMode(modes);
          setDraftPublic(pub);
        }
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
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
      const res = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const json = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok) {
        setLoginFeedback(json.error || "密码不对。");
      } else {
        setPassword("");
        setLoginFeedback("");
        await loadAdminData();
      }
    } catch {
      setLoginFeedback("请求失败，请稍后重试。");
    } finally {
      setLoginPending(false);
    }
  }

  async function handleLogout() {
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
      setProfileFeedback(res.ok ? "已更新，首页已同步生效。" : json.error || "保存失败。");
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
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setFragFeedback(json.error || "发布失败。");
      } else {
        setNewFragText("");
        setFragFeedback("已发布。");
        await loadAdminData();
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
    const res = await fetch("/api/admin/fragments", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: item.id, content: edited, status: "published" }),
    });
    if (res.ok) {
      await loadAdminData();
    }
  }

  async function handleUnpublishFragment(id: string) {
    const res = await fetch("/api/admin/fragments", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, status: "draft" }),
    });
    if (res.ok) {
      await loadAdminData();
    }
  }

  async function handleDeleteFragment(id: string) {
    if (!confirm("确定删除这条内容？")) return;
    const res = await fetch(`/api/admin/fragments?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    if (res.ok) {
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

  async function handleSaveReply(msg: InboxMessage) {
    const answerText = (draftAnswers[msg.id] || "").trim();
    const mode = replyInputMode[msg.id] || "serif";
    const activeFont: ReplyFontStyle =
      mode === "hand" ? "hand" : mode === "serif" ? "serif" : draftFonts[msg.id] || "serif";
    const inkData = mode === "draw" ? (draftInks[msg.id] ?? null) : null;
    const hasReplyContent = Boolean(answerText || (inkData && inkData.paths.length > 0));
    const wantPublic = Boolean(draftPublic[msg.id]);

    if (wantPublic && !hasReplyContent) {
      setInboxFeedback((prev) => ({ ...prev, [msg.id]: "公开展示前请先写下或手写回复。" }));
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
          isPublic: wantPublic,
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
        setDraftPublic((prev) => ({ ...prev, [msg.id]: nextIsPublic }));
        setInboxFeedback((prev) => ({
          ...prev,
          [msg.id]: !nextAnswer
            ? "已清空回复。"
            : nextIsPublic
              ? "已回复并公开到匿名提问箱（来信者也可在私密收件箱看到）。"
              : "已发送私密回复（不公开展示，仅来信者本人可见）。",
        }));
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
    const res = await fetch(`/api/admin/messages?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      await loadAdminData();
    }
  }

  const draftFragments = fragments.filter((f) => f.status === "draft");
  const publishedFragments = fragments.filter((f) => f.status !== "draft");
  const unreadCount = inbox.filter((m) => !parseReplyContent(m.answer).hasContent).length;

  return (
    <section className="view" aria-label="站长后台">
      <div className="subpage">
        <div className="subpage-top">
          <Link className="back-btn" href="/">
            ← 返回主页
          </Link>
          <h1 className="subpage-title">日记本后台</h1>
        </div>

        {loading ? (
          <p className="admin-empty">正在读取状态……</p>
        ) : !passwordConfigured ? (
          <div className="admin-notice">
            <p>
              服务端尚未设置 <code>ADMIN_PASSWORD</code> 环境变量。
            </p>
            <p>请在 Vercel 环境变量（或本地 <code>.env.local</code>）中配置后台密码后刷新页面。</p>
          </div>
        ) : !authenticated ? (
          <form className="admin-panel" onSubmit={handleLogin}>
            <p className="ask-intro">输入密码以进入日记本后台。</p>
            <label className="field">
              <span className="field-label">访问密码</span>
              <input
                className="field-input"
                type="password"
                autoFocus
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="请输入密码"
              />
            </label>
            <div className="admin-row">
              <span className="note-feedback" style={{ margin: 0 }}>
                {loginFeedback}
              </span>
              <button className="admin-btn" type="submit" disabled={loginPending}>
                进入
              </button>
            </div>
          </form>
        ) : (
          <div>
            {!supabaseConfigured && (
              <div className="admin-notice" style={{ marginBottom: 24 }}>
                <p>
                  尚未配置 Supabase（<code>NEXT_PUBLIC_SUPABASE_URL</code> 与{" "}
                  <code>SUPABASE_SERVICE_ROLE_KEY</code>），目前仅展示默认内容。
                </p>
              </div>
            )}

            <div className="admin-nav">
              <div className="admin-tabs" role="tablist">
                <button
                  className={`admin-tab ${activeTab === "profile" ? "is-active" : ""}`}
                  type="button"
                  onClick={() => setActiveTab("profile")}
                >
                  资料与此刻 {nowSuggestion ? "· 新建议" : ""}
                </button>
                <button
                  className={`admin-tab ${activeTab === "fragments" ? "is-active" : ""}`}
                  type="button"
                  onClick={() => setActiveTab("fragments")}
                >
                  碎碎念 {draftFragments.length > 0 ? `(草稿 ${draftFragments.length})` : ""}
                </button>
                <button
                  className={`admin-tab ${activeTab === "inbox" ? "is-active" : ""}`}
                  type="button"
                  onClick={() => setActiveTab("inbox")}
                >
                  收件箱 {unreadCount > 0 ? `(${unreadCount})` : ""}
                </button>
              </div>
              <button className="back-btn" type="button" onClick={handleLogout}>
                退出
              </button>
            </div>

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
                    <span className="note-feedback" style={{ margin: 0 }}>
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
                  <span className="note-feedback" style={{ margin: 0 }}>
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
                    <span className="note-feedback" style={{ margin: 0 }}>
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
                <p className="ask-intro" style={{ marginBottom: 4 }}>
                  首页底部的留字和匿名提问箱的来信都会出现在这里。你可以选择「宋体打字」「硬笔体打字」或「手写板亲笔写」，并决定是仅对方可见的私密回复还是公开到提问箱。
                </p>

                <div className="font-lab-box">
                  <div className="font-lab-head">
                    <span className="admin-box-title">
                      硬笔字体实验室{customFontName ? ` · 当前试打：${customFontName}` : ""}
                    </span>
                    <button
                      type="button"
                      className="admin-btn-ghost"
                      onClick={() => setFontLabOpen((prev) => !prev)}
                    >
                      {fontLabOpen ? "收起" : "展开试打自己的字库"}
                    </button>
                  </div>
                  {fontLabOpen ? (
                    <>
                      <p className="font-lab-desc">
                        想把自己的硬笔字变成打字字体：可用「手迹造字 / 字由造字 / Calligraphr」导出 <code>.ttf</code> 或 <code>.woff2</code>。先点下方选择字体文件即可实时试打；满意后重命名为 <code>wincy-hand.woff2</code> 放进 <code>public/fonts/</code> 就能全站生效。
                      </p>
                      <div className="admin-actions-inline">
                        <label className="font-lab-file-label">
                          <span>选择本地字体文件（.ttf / .otf / .woff2）</span>
                          <input
                            className="font-lab-file-input"
                            type="file"
                            accept=".ttf,.otf,.woff,.woff2"
                            onChange={(e) => void handleLoadCustomFont(e)}
                          />
                        </label>
                      </div>
                      <input
                        className="font-lab-preview is-hand-font"
                        type="text"
                        value={fontSampleText}
                        onChange={(e) => setFontSampleText(e.target.value)}
                        aria-label="硬笔字体实时预览输入框"
                      />
                      {customFontFeedback ? (
                        <p className="note-feedback" style={{ margin: 0 }}>
                          {customFontFeedback}
                        </p>
                      ) : null}
                    </>
                  ) : null}
                </div>

                <ul className="admin-list">
                  {inbox.length === 0 ? (
                    <li className="admin-empty">收件箱还是空的。</li>
                  ) : (
                    inbox.map((msg) => {
                      const wantPublic = Boolean(draftPublic[msg.id]);
                      const mode = replyInputMode[msg.id] || "serif";
                      const answerText = (draftAnswers[msg.id] || "").trim();
                      const currentInk = draftInks[msg.id] ?? null;
                      const hasExistingReply = parseReplyContent(msg.answer).hasContent;
                      const hasDraftReply = Boolean(
                        answerText || (mode === "draw" && currentInk && currentInk.paths.length > 0),
                      );
                      const statusText = hasExistingReply
                        ? msg.is_public
                          ? "已公开回复"
                          : "已私密回复"
                        : "待回复";

                      return (
                        <li key={msg.id} className="admin-list-item">
                          <div className="admin-item-head">
                            <span>
                              {formatDateLabel(msg.created_at)} ·{" "}
                              {msg.source === "ask" ? "提问箱" : "首页留字"} · {statusText}
                            </span>
                            <div className="admin-actions-inline">
                              {msg.receipt_token ? (
                                <button
                                  type="button"
                                  className="admin-btn-ghost"
                                  onClick={() => handleCopyReceiptLink(msg)}
                                >
                                  复制回信链接
                                </button>
                              ) : null}
                              <button
                                type="button"
                                className="admin-btn-ghost"
                                onClick={() => handleDeleteMessage(msg.id)}
                              >
                                删除
                              </button>
                            </div>
                          </div>
                          <p className="fragment-text">{msg.content}</p>

                          <div className="reply-style-bar" role="group" aria-label="回复方式">
                            {(
                              [
                                ["serif", "宋体打字"],
                                ["hand", "硬笔体打字"],
                                ["draw", "手写板亲笔写"],
                              ] as const
                            ).map(([key, label]) => (
                              <button
                                key={key}
                                type="button"
                                className={`ink-tool-btn ${mode === key ? "is-active" : ""}`}
                                onClick={() => {
                                  setReplyInputMode((prev) => ({ ...prev, [msg.id]: key }));
                                  if (key === "serif" || key === "hand") {
                                    setDraftFonts((prev) => ({ ...prev, [msg.id]: key }));
                                  }
                                }}
                              >
                                {label}
                              </button>
                            ))}
                          </div>

                          {mode === "draw" ? (
                            <>
                              <HandwritingPad
                                value={currentInk}
                                onChange={(nextInk) =>
                                  setDraftInks((prev) => ({ ...prev, [msg.id]: nextInk }))
                                }
                              />
                              <input
                                className="field-input"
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
                            </>
                          ) : (
                            <textarea
                              className={`ask-textarea ${mode === "hand" ? "is-hand-font" : ""}`}
                              rows={2}
                              value={draftAnswers[msg.id] || ""}
                              onChange={(e) =>
                                setDraftAnswers((prev) => ({ ...prev, [msg.id]: e.target.value }))
                              }
                              placeholder={
                                mode === "hand"
                                  ? "用硬笔手写字体写下回复（默认私密回复）……"
                                  : "写下给对方的回复（默认私密回复，仅来信者可见）……"
                              }
                            />
                          )}

                          <div className="admin-row">
                            <div className="reply-mode-group" role="group" aria-label="回复可见性">
                              <button
                                type="button"
                                className={`reply-mode-btn ${!wantPublic ? "is-active" : ""}`}
                                onClick={() =>
                                  setDraftPublic((prev) => ({ ...prev, [msg.id]: false }))
                                }
                              >
                                私密回复 · 仅对方可见
                              </button>
                              <button
                                type="button"
                                className={`reply-mode-btn ${wantPublic ? "is-active" : ""}`}
                                onClick={() =>
                                  setDraftPublic((prev) => ({ ...prev, [msg.id]: true }))
                                }
                              >
                                公开回复 · 同步提问箱
                              </button>
                            </div>
                            <button
                              type="button"
                              className="admin-btn"
                              onClick={() => handleSaveReply(msg)}
                            >
                              {!hasDraftReply && hasExistingReply
                                ? "清空回复"
                                : wantPublic
                                  ? "回复并公开"
                                  : "发送私密回复"}
                            </button>
                          </div>
                          {inboxFeedback[msg.id] ? (
                            <p className="note-feedback" style={{ margin: 0 }}>
                              {inboxFeedback[msg.id]}
                            </p>
                          ) : null}
                        </li>
                      );
                    })
                  )}
                </ul>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
