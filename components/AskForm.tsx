"use client";

import { useState, type FormEvent } from "react";
import { getBrowserSupabase } from "@/lib/supabase";

const LOCAL_STORAGE_KEY = "wincy_anonymous_inbox_v1";

export function AskForm() {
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
          source: "ask",
          is_public: false,
          answer: null,
        });
        if (error) throw error;
      } else {
        const existing = JSON.parse(localStorage.getItem(LOCAL_STORAGE_KEY) || "[]");
        existing.unshift({ content: text, source: "ask", createdAt: new Date().toISOString() });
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
    <div className="ask-form-wrap">
      <form onSubmit={handleSubmit} autoComplete="off">
        <textarea
          className="ask-textarea"
          maxLength={500}
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder="写下你想说的话……"
          aria-label="匿名提问输入框"
        />
        <div className="ask-actions">
          <span className="note-feedback" style={{ margin: 0 }} role="status" aria-live="polite">
            {feedback}
          </span>
          <button className="note-submit" type="submit" disabled={submitting}>
            寄出
          </button>
        </div>
      </form>
    </div>
  );
}
