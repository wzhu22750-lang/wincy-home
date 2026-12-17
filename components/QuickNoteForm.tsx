"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { trackEvent } from "@/lib/analytics-client";
import {
  RECEIPTS_UPDATED_EVENT,
  buildReceiptUrl,
  fetchCachedReceipts,
  getMemoryCachedReceipts,
  getSeenRepliesMap,
  primeReceiptItem,
} from "@/lib/receipt-client";
import type { VisitorReceiptItem } from "@/lib/types";
import { Magnetic } from "./Magnetic";

const MESSAGE_LIMIT = 240;

export function QuickNoteForm() {
  const [content, setContent] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [justSentToken, setJustSentToken] = useState<string | null>(null);
  const [sentPulse, setSentPulse] = useState(false);
  const [copiedJustSent, setCopiedJustSent] = useState(false);
  const initialCached = getMemoryCachedReceipts();
  const [totalCount, setTotalCount] = useState(() => initialCached?.length ?? 0);
  const [newReplyCount, setNewReplyCount] = useState(() => {
    if (!initialCached) return 0;
    const seenMap = getSeenRepliesMap();
    return initialCached.filter(
      (item) => item.answeredAt && seenMap[item.receiptToken] !== item.answeredAt,
    ).length;
  });
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  const checkStoredReplies = useCallback(async (force = false) => {
    const items = await fetchCachedReceipts({ force });
    const seenMap = getSeenRepliesMap();
    let unread = 0;
    for (const item of items) {
      if (item.answeredAt && seenMap[item.receiptToken] !== item.answeredAt) {
        unread += 1;
      }
    }
    setTotalCount(items.length);
    setNewReplyCount(unread);
  }, []);

  useEffect(() => {
    void checkStoredReplies(false);
    const handleUpdate = () => {
      void checkStoredReplies(false);
    };
    const handleStorage = () => {
      void checkStoredReplies(true);
    };
    window.addEventListener(RECEIPTS_UPDATED_EVENT, handleUpdate);
    window.addEventListener("storage", handleStorage);
    return () => {
      window.removeEventListener(RECEIPTS_UPDATED_EVENT, handleUpdate);
      window.removeEventListener("storage", handleStorage);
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
        setFeedback("暂时无法寄出，文字仍在输入框中，请稍后再试。");
        return;
      }

      if (!res.ok || !json.item?.receiptToken) {
        setFeedback(json.error || "刚刚没寄出去，稍后再试一次。");
        return;
      }

      primeReceiptItem(json.item);
      trackEvent({ eventType: "note_submit" });
      setContent("");
      setSentPulse(true);
      window.setTimeout(() => setSentPulse(false), 520);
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
      <form
        className={sentPulse ? "note-form note-form-sent" : "note-form"}
        onSubmit={handleSubmit}
        autoComplete="off"
      >
        <input
          className="note-input"
          type="text"
          enterKeyHint="send"
          maxLength={MESSAGE_LIMIT}
          readOnly={submitting}
          value={content}
          onChange={(e) => {
            setContent(e.target.value);
            setFeedback("");
            setJustSentToken(null);
          }}
          placeholder="留一句不需要署名的字……"
          aria-label="留一句不需要署名的字"
        />
        <Magnetic strength={4}>
          <button className="note-submit" type="submit" disabled={submitting}>
            寄出
          </button>
        </Magnetic>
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
                  prefetch={true}
                  href={`/ask?r=${encodeURIComponent(justSentToken)}`}
                >
                  去提问箱等回信 →
                </Link>
              </>
            ) : null}
          </div>
        ) : content.length >= MESSAGE_LIMIT - 40 ? (
          <span>{content.length} / {MESSAGE_LIMIT}</span>
        ) : newReplyCount > 0 ? (
          <Link className="note-inbox-link is-unread" prefetch={true} href="/ask?tab=private">
            收到 {newReplyCount} 封新回信 · 点击查看 →
          </Link>
        ) : totalCount > 0 ? (
          <Link className="note-inbox-link" prefetch={true} href="/ask?tab=private">
            我的来信（{totalCount}） →
          </Link>
        ) : null}
      </div>
    </div>
  );
}
