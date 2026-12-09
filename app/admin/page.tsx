"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { formatDateLabel } from "@/lib/supabase";
import type { FragmentItem, InboxMessage, SiteSettings } from "@/lib/types";

type AdminTab = "profile" | "fragments" | "inbox";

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
  const [profileFeedback, setProfileFeedback] = useState("");
  const [profilePending, setProfilePending] = useState(false);

  // 碎碎念与同步
  const [fragments, setFragments] = useState<FragmentItem[]>([]);
  const [newFragDate, setNewFragDate] = useState(() => formatDateLabel(new Date().toISOString()));
  const [newFragText, setNewFragText] = useState("");
  const [fragFeedback, setFragFeedback] = useState("");
  const [fragPending, setFragPending] = useState(false);
  const [syncPending, setSyncPending] = useState(false);
  const [syncFeedback, setSyncFeedback] = useState("每日自动同步 X 亮点，也可随时手动触发。");

  // 收件箱
  const [inbox, setInbox] = useState<InboxMessage[]>([]);
  const [draftAnswers, setDraftAnswers] = useState<Record<string, string>>({});
  const [draftPublic, setDraftPublic] = useState<Record<string, boolean>>({});
  const [inboxFeedback, setInboxFeedback] = useState<Record<string, string>>({});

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
        }
        if (Array.isArray(data.fragments)) {
          setFragments(data.fragments);
        }
        if (Array.isArray(data.inbox)) {
          setInbox(data.inbox);
          const ans: Record<string, string> = {};
          const pub: Record<string, boolean> = {};
          for (const m of data.inbox) {
            ans[m.id] = m.answer || "";
            pub[m.id] = Boolean(m.is_public);
          }
          setDraftAnswers(ans);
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

  async function handleDeleteFragment(id: string) {
    if (!confirm("确定删除这条碎碎念？")) return;
    const res = await fetch(`/api/admin/fragments?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      await loadAdminData();
    }
  }

  async function handleSyncX() {
    setSyncPending(true);
    setSyncFeedback("正在同步 X 亮点……");
    try {
      const res = await fetch("/api/sync-x", { method: "POST" });
      const json = (await res.json()) as { synced?: number; error?: string };
      if (!res.ok) {
        setSyncFeedback(json.error || "同步失败，请检查环境变量配置。");
      } else {
        setSyncFeedback(`同步完成，本次更新 ${json.synced ?? 0} 条亮点。`);
        await loadAdminData();
      }
    } catch {
      setSyncFeedback("同步请求失败，请稍后再试。");
    } finally {
      setSyncPending(false);
    }
  }

  async function handleSaveReply(msg: InboxMessage) {
    const answerText = (draftAnswers[msg.id] || "").trim();
    const wantPublic = Boolean(draftPublic[msg.id]);

    if (wantPublic && !answerText) {
      setInboxFeedback((prev) => ({ ...prev, [msg.id]: "公开展示前请先写下回复。" }));
      return;
    }

    setInboxFeedback((prev) => ({ ...prev, [msg.id]: "保存中……" }));
    try {
      const res = await fetch("/api/admin/messages", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: msg.id, answer: answerText, isPublic: wantPublic }),
      });
      const json = (await res.json()) as { error?: string; isPublic?: boolean };
      setInboxFeedback((prev) => ({
        ...prev,
        [msg.id]: res.ok
          ? json.isPublic
            ? "已保存并公开到匿名提问箱。"
            : "已保存。"
          : json.error || "保存失败。",
      }));
    } catch {
      setInboxFeedback((prev) => ({ ...prev, [msg.id]: "保存失败，请重试。" }));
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

  const unreadCount = inbox.filter((m) => !m.answer).length;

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
                  <code>SUPABASE_SERVICE_ROLE_KEY</code>），目前仅展示默认内容，保存前请先在
                  Vercel 或 <code>.env.local</code> 配好环境变量。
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
                  资料与此刻
                </button>
                <button
                  className={`admin-tab ${activeTab === "fragments" ? "is-active" : ""}`}
                  type="button"
                  onClick={() => setActiveTab("fragments")}
                >
                  碎碎念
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
            )}

            {activeTab === "fragments" && (
              <div className="admin-tab-panel">
                <div className="admin-sync-bar">
                  <span className="note-feedback" style={{ margin: 0 }}>
                    {syncFeedback}
                  </span>
                  <button
                    className="admin-btn-outline"
                    type="button"
                    disabled={syncPending}
                    onClick={handleSyncX}
                  >
                    同步 X 亮点
                  </button>
                </div>

                <form className="admin-subform" onSubmit={handleAddFragment}>
                  <label className="field" style={{ maxWidth: 140 }}>
                    <span className="field-label">日期</span>
                    <input
                      className="field-input"
                      type="text"
                      required
                      value={newFragDate}
                      onChange={(e) => setNewFragDate(e.target.value)}
                      placeholder="2026.12.09"
                    />
                  </label>
                  <label className="field">
                    <span className="field-label">写一条新的碎碎念</span>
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

                <ul className="admin-list">
                  {fragments.length === 0 ? (
                    <li className="admin-empty">暂无碎碎念。</li>
                  ) : (
                    fragments.map((item) => (
                      <li key={item.id} className="admin-list-item">
                        <div className="admin-item-head">
                          <span>
                            {item.dateLabel}
                            {item.source === "x_highlight" ? " · X 亮点" : ""}
                          </span>
                          <button
                            type="button"
                            className="admin-btn-ghost"
                            onClick={() => handleDeleteFragment(item.id)}
                          >
                            删除
                          </button>
                        </div>
                        <p className="fragment-text">{item.content}</p>
                      </li>
                    ))
                  )}
                </ul>
              </div>
            )}

            {activeTab === "inbox" && (
              <div className="admin-tab-panel">
                <p className="ask-intro" style={{ marginBottom: 4 }}>
                  首页底部的留字和匿名提问箱的来信都会出现在这里。填写回复并勾选“公开”后会展示在匿名提问箱页面。
                </p>
                <ul className="admin-list">
                  {inbox.length === 0 ? (
                    <li className="admin-empty">收件箱还是空的。</li>
                  ) : (
                    inbox.map((msg) => (
                      <li key={msg.id} className="admin-list-item">
                        <div className="admin-item-head">
                          <span>
                            {formatDateLabel(msg.created_at)} ·{" "}
                            {msg.source === "ask" ? "提问箱" : "首页留字"}
                          </span>
                          <button
                            type="button"
                            className="admin-btn-ghost"
                            onClick={() => handleDeleteMessage(msg.id)}
                          >
                            删除
                          </button>
                        </div>
                        <p className="fragment-text">{msg.content}</p>
                        <textarea
                          className="ask-textarea"
                          rows={2}
                          value={draftAnswers[msg.id] || ""}
                          onChange={(e) =>
                            setDraftAnswers((prev) => ({ ...prev, [msg.id]: e.target.value }))
                          }
                          placeholder="写下回复（留空则仅私密保存）……"
                        />
                        <div className="admin-row">
                          <label className="admin-checkbox">
                            <input
                              type="checkbox"
                              checked={Boolean(draftPublic[msg.id])}
                              onChange={(e) =>
                                setDraftPublic((prev) => ({
                                  ...prev,
                                  [msg.id]: e.target.checked,
                                }))
                              }
                            />
                            <span>公开到匿名提问箱</span>
                          </label>
                          <button
                            type="button"
                            className="admin-btn"
                            onClick={() => handleSaveReply(msg)}
                          >
                            保存回复
                          </button>
                        </div>
                        {inboxFeedback[msg.id] ? (
                          <p className="note-feedback" style={{ margin: 0 }}>
                            {inboxFeedback[msg.id]}
                          </p>
                        ) : null}
                      </li>
                    ))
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
