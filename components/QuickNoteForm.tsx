"use client";

import { useState, type FormEvent } from "react";
import { getBrowserSupabase } from "@/lib/supabase";

const LOCAL_STORAGE_KEY = "wincy_anonymous_inbox_v1";

export function QuickNoteForm() {
  const [content, setContent] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState("");

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const text = content.trim();
    if (!text) {
      setFeedback("先写下一点字吧。");
      return;
    }

    setSubmitting(true);
    setFeedback("寄出中……");

    try {
      const supabase = getBrowserSupabase();
      if (supabase) {
        const { error } = await supabase.from("messages").insert({
          content: text,
          source: "home",
          is_public: false,
          answer: null,
        });
        if (error) throw error;
      } else {
        const existing = JSON.parse(localStorage.getItem(LOCAL_STORAGE_KEY) || "[]");
        existing.unshift({ content: text, source: "home", createdAt: new Date().toISOString() });
        localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(existing));
      }
      setContent("");
      setFeedback("已收到，谢谢你的字。");
    } catch {
      setFeedback("刚刚没寄出去，稍后再试一次。");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="quick-note">
      <form className="note-form" onSubmit={handleSubmit} autoComplete="off">
        <input
          className="note-input"
          type="text"
          maxLength={240}
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder="留一句不需要署名的字……"
          aria-label="留一句不需要署名的字"
        />
        <button className="note-submit" type="submit" disabled={submitting}>
          寄出
        </button>
      </form>
      <p className="note-feedback" role="status" aria-live="polite">
        {feedback}
      </p>
    </div>
  );
}
