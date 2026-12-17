"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { trackEvent } from "@/lib/analytics-client";
import { buildReceiptUrl, notifyLetterSent, primeReceiptItem } from "@/lib/receipt-client";
import type { VisitorReceiptItem } from "@/lib/types";

const MESSAGE_LIMIT = 500;

export function AskForm({ diaryId }: { diaryId?: string }) {
  const [content, setContent] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [justSentToken, setJustSentToken] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  async function handleCopyLink() {
    if (!justSentToken) return;
    try {
      await navigator.clipboard.writeText(buildReceiptUrl(justSentToken));
      setCopiedLink(true);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => {
        setCopiedLink(false);
      }, 2000);
    } catch {
      setFeedback("复制失败，请检查浏览器剪贴板权限。");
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
    setCopiedLink(false);

    try {
      const res = await fetch("/api/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: text, source: "ask", diaryId }),
      });

      const json = (await res.json()) as {
        ok?: boolean;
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
      notifyLetterSent();
      trackEvent({ eventType: "letter_submit", diaryId });
      setContent("");
      setJustSentToken(json.item.receiptToken);
      setFeedback(diaryId ? "已寄出，可在匿名提问箱的「私密回信」查看回复。" : "已寄出，可在左侧「私密回信」查看回信。");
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
          maxLength={MESSAGE_LIMIT}
          readOnly={submitting}
          value={content}
          onChange={(e) => {
            setContent(e.target.value);
            setFeedback("");
            setJustSentToken(null);
          }}
          placeholder={diaryId ? "写一封匿名回信，只有站长能看到……" : "写下你想说的话……"}
          aria-label={diaryId ? "日记匿名回信" : "匿名提问输入框"}
        />
        <div className="ask-actions">
          <div className="note-feedback" style={{ margin: 0 }} role="status" aria-live="polite">
            {feedback ? (
              <div className="note-inline-actions">
                <span>{feedback}</span>
                {justSentToken ? (
                  <button
                    type="button"
                    className="note-inline-btn"
                    onClick={() => void handleCopyLink()}
                  >
                    {copiedLink ? "已复制链接" : "复制回信链接"}
                  </button>
                ) : null}
              </div>
            ) : content.length > 0 ? (
              <span>{content.length} / {MESSAGE_LIMIT}</span>
            ) : null}
          </div>
          <button className="note-submit" type="submit" disabled={submitting}>
            寄出
          </button>
        </div>
      </form>
    </div>
  );
}
