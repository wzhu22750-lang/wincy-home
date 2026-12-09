"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import type { Session } from "@supabase/supabase-js";
import {
  formatDateLabel,
  getBrowserSupabase,
  isSupabaseConfigured,
} from "@/lib/supabase";
import type { FragmentItem, InboxMessage } from "@/lib/types";

type AdminTab = "profile" | "fragments" | "inbox";

export default function AdminPage() {
  const [session, setSession] = useState<Session | null>(null);
  const [loadingSession, setLoadingSession] = useState(true);
  const [activeTab, setActiveTab] = useState<AdminTab>("profile");

  // 登录表单
  const [email, setEmail] = useState("");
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
    const supabase = getBrowserSupabase();
    if (!supabase) return;

    const [settingsRes, fragmentsRes, inboxRes] = await Promise.all([
      supabase.from("site_settings").select("*").eq("id", 1).maybeSingle(),
      supabase
        .from("fragments")
        .select("id, date_label, content, source, source_url, published_at")
        .order("published_at", { ascending: false })
        .order("created_at", { ascending: false }),
      supabase.from("messages").select("*").order("created_at", { ascending: false }),
    ]);

    if (settingsRes.data) {
      setName(settingsRes.data.name || "Wincy");
      setBio(settingsRes.data.bio || "");
      setLocation(settingsRes.data.location || "");
      setNowText(
        Array.isArray(settingsRes.data.now_lines)
          ? (settingsRes.data.now_lines as string[]).join("\n")
          : ""
      );
    }

    if (Array.isArray(fragmentsRes.data)) {
      setFragments(
        fragmentsRes.data.map((row) => ({
          id: row.id as string,
          dateLabel: row.date_label as string,
          content: row.content as string,
          source: row.source === "x_highlight" ? "x_highlight" : "manual",
          sourceUrl: (row.source_url as string | null) ?? null,
          publishedAt: row.published_at as string,
        }))
      );
    }

    if (Array.isArray(inboxRes.data)) {
      const list = inboxRes.data as InboxMessage[];
      setInbox(list);
      const ans: Record<string, string> = {};
      const pub: Record<string, boolean> = {};
      for (const m of list) {
        ans[m.id] = m.answer || "";
        pub[m.id] = Boolean(m.is_public);
      }
      setDraftAnswers(ans);
      setDraftPublic(pub);
    }
  }, []);

  useEffect(() => {
    const supabase = getBrowserSupabase();
    if (!supabase) {
      setLoadingSession(false);
      return;
    }

    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session ?? null);
      setLoadingSession(false);
      if (data.session) {
        void loadAdminData();
      }
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      if (nextSession) {
        void loadAdminData();
      }
    });

    return () => subscription.unsubscribe();
  }, [loadAdminData]);

  async function handleLogin(e: FormEvent) {
    e.preventDefault();
    const supabase = getBrowserSupabase();
    if (!supabase) return;

    setLoginPending(true);
    setLoginFeedback("登录中……");
    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    setLoginPending(false);
    if (error) {
      setLoginFeedback("邮箱或密码不对。");
    } else {
      setLoginFeedback("");
    }
  }

  async function handleLogout() {
    const supabase = getBrowserSupabase();
    if (!supabase) return;
    await supabase.auth.signOut();
    setSession(null);
  }

  async function handleSaveProfile(e: FormEvent) {
    e.preventDefault();
    const supabase = getBrowserSupabase();
    if (!supabase) return;

    const lines = nowText
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean);

    setProfilePending(true);
    setProfileFeedback("保存中……");

    const { error } = await supabase
      .from("site_settings")
      .update({
        name: name.trim(),
        bio: bio.trim(),
        location: location.trim(),
        now_lines: lines,
        updated_at: new Date().toISOString(),
      })
      .eq("id", 1);

    setProfilePending(false);
    setProfileFeedback(error ? "保存失败，请检查权限或网络。" : "已更新，首页已同步生效。");
  }

  async function handleAddFragment(e: FormEvent) {
    e.preventDefault();
    const supabase = getBrowserSupabase();
    if (!supabase) return;
    const text = newFragText.trim();
    if (!text) return;

    setFragPending(true);
    setFragFeedback("发布中……");

    const { error } = await supabase.from("fragments").insert({
      date_label: newFragDate.trim() || formatDateLabel(new Date().toISOString()),
      content: text,
      source: "manual",
      published_at: new Date().toISOString(),
    });

    setFragPending(false);
    if (error) {
      setFragFeedback("发布失败，请重试。");
      return;
    }
    setNewFragText("");
    setFragFeedback("已发布。");
    await loadAdminData();
  }

  async function handleDeleteFragment(id: string) {
    if (!confirm("确定删除这条碎碎念？")) return;
    const supabase = getBrowserSupabase();
    if (!supabase) return;
    const { error } = await supabase.from("fragments").delete().eq("id", id);
    if (!error) {
      await loadAdminData();
    }
  }

  async function handleSyncX() {
    if (!session?.access_token) return;
    setSyncPending(true);
    setSyncFeedback("正在同步 X 亮点……");

    try {
      const res = await fetch("/api/sync-x", {
        method: "POST",
        headers: { Authorization: `Bearer ${session.access_token}` },
      });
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
    const supabase = getBrowserSupabase();
    if (!supabase) return;

    const answerText = (draftAnswers[msg.id] || "").trim();
    const wantPublic = Boolean(draftPublic[msg.id]);

    if (wantPublic && !answerText) {
      setInboxFeedback((prev) => ({ ...prev, [msg.id]: "公开展示前请先写下回复。" }));
      return;
    }

    setInboxFeedback((prev) => ({ ...prev, [msg.id]: "保存中……" }));

    const { error } = await supabase
      .from("messages")
      .update({
        answer: answerText || null,
        is_public: wantPublic && Boolean(answerText),
        answered_at: answerText ? new Date().toISOString() : null,
      })
      .eq("id", msg.id);

    setInboxFeedback((prev) => ({
      ...prev,
      [msg.id]: error
        ? "保存失败，请重试。"
        : wantPublic
          ? "已保存并公开到匿名提问箱。"
          : "已保存。",
    }));
  }

  async function handleDeleteMessage(id: string) {
    if (!confirm("确定删除这条来信？")) return;
    const supabase = getBrowserSupabase();
    if (!supabase) return;
    const { error } = await supabase.from("messages").delete().eq("id", id);
    if (!error) {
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

        {!isSupabaseConfigured ? (
          <div className="admin-notice">
            <p>当前尚未配置 Supabase，页面正在使用本地默认数据运行。</p>
            <p>
              在 Vercel 环境变量（或本地 <code>.env.local</code>）中填入{" "}
              <code>NEXT_PUBLIC_SUPABASE_URL</code> 与{" "}
              <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code> 后，即可在此实时修改内容并查看匿名收件箱。
            </p>
          </div>
        ) : loadingSession ? (
          <p className="admin-empty">正在读取状态……</p>
        ) : !session ? (
          <form className="admin-panel" onSubmit={handleLogin}>
            <p className="ask-intro">请使用你在 Supabase 后台创建的管理员邮箱登录。</p>
            <label className="field">
              <span className="field-label">邮箱</span>
              <input
                className="field-input"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
              />
            </label>
            <label className="field">
              <span className="field-label">密码</span>
              <input
                className="field-input"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
              />
            </label>
            <div className="admin-row">
              <span className="note-feedback" style={{ margin: 0 }}>
                {loginFeedback}
              </span>
              <button className="admin-btn" type="submit" disabled={loginPending}>
                登录
              </button>
            </div>
          </form>
        ) : (
          <div>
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
