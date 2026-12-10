"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import {
  RECEIPTS_UPDATED_EVENT,
  buildReceiptUrl,
  getSeenRepliesMap,
  getStoredReceiptTokens,
  saveReceiptToken,
  syncReceiptTokens,
} from "@/lib/receipt-client";
import type { VisitorReceiptItem } from "@/lib/types";

const LOCAL_STORAGE_KEY = "wincy_anonymous_inbox_v1";

export function QuickNoteForm() {
  const [content, setContent] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [justSentToken, setJustSentToken] = useState<string | null>(null);
  const [copiedJustSent, setCopiedJustSent] = useState(false);
  const [totalCount, setTotalCount] = useState(0);
  const [newReplyCount, setNewReplyCount] = useState(0);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  const checkStoredReplies = useCallback(async () => {
    const tokens = getStoredReceiptTokens();

    try {
      const res = await fetch("/api/messages/receipts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tokens }),
        cache: "no-store",
      });
      if (!res.ok) return;
      const json = (await res.json()) as { items?: VisitorReceiptItem[] };
      const items = Array.isArray(json.items) ? json.items : [];
      syncReceiptTokens(items.map((item) => item.receiptToken));
      const seenMap = getSeenRepliesMap();
      let unread = 0;
      for (const item of items) {
        if (item.answeredAt && seenMap[item.receiptToken] !== item.answeredAt) {
          unread += 1;
        }
      }
      setTotalCount(items.length);
      setNewReplyCount(unread);
    } catch {
      // Ignore silent background receipt checks on home page.
    }
  }, []);

  useEffect(() => {
    void checkStoredReplies();
    const handleUpdate = () => {
      void checkStoredReplies();
    };
    window.addEventListener(RECEIPTS_UPDATED_EVENT, handleUpdate);
    window.addEventListener("storage", handleUpdate);
    return () => {
      window.removeEventListener(RECEIPTS_UPDATED_EVENT, handleUpdate);
      window.removeEventListener("storage", handleUpdate);
    };
  }, [checkStoredReplies]);

  async function handleCopyJustSent() {
    if (!justSentToken) return;
    try {
      await navigator.clipboard.writeText(buildReceiptUrl(justSentToken));
      setCopiedJustSent(true);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => {
        setCopiedJustSent(false);
      }, 2000);
    } catch {
      setFeedback("复制失败，可点右侧链接前往提问箱查看回执。");
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const text = content.trim();
    if (!text) {
      setFeedback("先写下一点字吧。");
      setJustSentToken(null);
      return;
    }

    setSubmitting(true);
    setFeedback("寄出中……");
    setJustSentToken(null);
    setCopiedJustSent(false);

    try {
      const res = await fetch("/api/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: text, source: "home" }),
      });
      const json = (await res.json()) as {
        error?: string;
        fallbackLocal?: boolean;
        item?: VisitorReceiptItem;
      };

      if (res.status === 503 && json.fallbackLocal) {
        const existing = JSON.parse(localStorage.getItem(LOCAL_STORAGE_KEY) || "[]");
        existing.unshift({ content: text, source: "home", createdAt: new Date().toISOString() });
        localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(existing));
        setContent("");
        setFeedback("已收到，谢谢你的字。");
        return;
      }

      if (!res.ok || !json.item?.receiptToken) {
        setFeedback(json.error || "刚刚没寄出去，稍后再试一次。");
        return;
      }

      saveReceiptToken(json.item.receiptToken);
      setContent("");
      setJustSentToken(json.item.receiptToken);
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
      <div className="note-feedback" role="status" aria-live="polite">
        {feedback ? (
          <div className="note-inline-actions">
            <span>{feedback}</span>
            {justSentToken ? (
              <>
                <button
                  type="button"
                  className="note-inline-btn"
                  onClick={() => void handleCopyJustSent()}
                >
                  {copiedJustSent ? "已复制链接" : "复制回信链接"}
                </button>
                <span aria-hidden="true">·</span>
                <Link
                  className="note-inline-link"
                  href={`/ask?r=${encodeURIComponent(justSentToken)}`}
                >
                  去提问箱等回信 →
                </Link>
              </>
            ) : null}
          </div>
        ) : newReplyCount > 0 ? (
          <Link className="note-inbox-link is-unread" href="/ask?tab=private">
            收到 {newReplyCount} 封新回信 · 点击查看 →
          </Link>
        ) : totalCount > 0 ? (
          <Link className="note-inbox-link" href="/ask?tab=private">
            我的来信（{totalCount}） →
          </Link>
        ) : null}
      </div>
    </div>
  );
}
