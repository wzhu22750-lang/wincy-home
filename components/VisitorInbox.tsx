"use client";

import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { ReplyContent } from "@/components/ReplyContent";
import {
  RECEIPTS_UPDATED_EVENT,
  buildReceiptUrl,
  getSeenRepliesMap,
  getStoredReceiptTokens,
  markRepliesSeen,
  parseReceiptInput,
  removeStoredReceiptToken,
  saveReceiptToken,
  syncReceiptTokens,
} from "@/lib/receipt-client";
import type { VisitorReceiptItem } from "@/lib/types";

export function VisitorInbox() {
  const searchParams = useSearchParams();
  const urlReceiptParam = searchParams.get("r") || searchParams.get("receipt");

  const [items, setItems] = useState<VisitorReceiptItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [newReplyTokens, setNewReplyTokens] = useState<Set<string>>(() => new Set());
  const [highlightedToken, setHighlightedToken] = useState<string | null>(null);
  const [copiedToken, setCopiedToken] = useState<string | null>(null);

  const requestIdRef = useRef(0);
  const removedTokensRef = useRef<Set<string>>(new Set());
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  const loadReceipts = useCallback(async () => {
    const tokens = getStoredReceiptTokens();
    const currentReqId = ++requestIdRef.current;

    try {
      const res = await fetch("/api/messages/receipts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tokens }),
        cache: "no-store",
      });
      if (!res.ok) {
        if (currentReqId === requestIdRef.current) {
          setLoading(false);
        }
        return;
      }

      const json = (await res.json()) as { ok?: boolean; items?: VisitorReceiptItem[] };
      if (currentReqId !== requestIdRef.current) return;

      const fetched = (Array.isArray(json.items) ? json.items : []).filter(
        (item) => !removedTokensRef.current.has(item.receiptToken),
      );
      syncReceiptTokens(fetched.map((item) => item.receiptToken));

      const seenMap = getSeenRepliesMap();
      const freshTokens = new Set<string>();
      for (const item of fetched) {
        if (item.answeredAt && seenMap[item.receiptToken] !== item.answeredAt) {
          freshTokens.add(item.receiptToken);
        }
      }

      if (freshTokens.size > 0) {
        setNewReplyTokens((prev) => {
          const next = new Set(prev);
          for (const t of freshTokens) next.add(t);
          return next;
        });
      }

      markRepliesSeen(fetched);
      setItems(fetched);
    } catch {
      // Ignore transient network errors when checking cached receipts.
    } finally {
      if (currentReqId === requestIdRef.current) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    if (urlReceiptParam) {
      const parsed = parseReceiptInput(urlReceiptParam);
      if (parsed) {
        removedTokensRef.current.delete(parsed);
        saveReceiptToken(parsed);
        setHighlightedToken(parsed);
      }
    }
    void loadReceipts();
  }, [urlReceiptParam, loadReceipts]);

  useEffect(() => {
    const handleUpdate = () => {
      void loadReceipts();
    };
    window.addEventListener(RECEIPTS_UPDATED_EVENT, handleUpdate);
    window.addEventListener("storage", handleUpdate);
    return () => {
      window.removeEventListener(RECEIPTS_UPDATED_EVENT, handleUpdate);
      window.removeEventListener("storage", handleUpdate);
    };
  }, [loadReceipts]);

  async function handleCopyLink(token: string) {
    try {
      await navigator.clipboard.writeText(buildReceiptUrl(token));
      setCopiedToken(token);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => {
        setCopiedToken(null);
      }, 2000);
    } catch {
      // Ignore clipboard failures.
    }
  }

  async function handleRemove(token: string) {
    removedTokensRef.current.add(token);
    setItems((prev) => prev.filter((item) => item.receiptToken !== token));
    if (highlightedToken === token) {
      setHighlightedToken(null);
    }
    removeStoredReceiptToken(token);

    try {
      await fetch("/api/messages/receipts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tokens: getStoredReceiptTokens(),
          removeToken: token,
        }),
        cache: "no-store",
      });
    } catch {
      // Ignore network failures; local removal already took effect.
    }
  }

  if (loading || items.length === 0) {
    return null;
  }

  const repliedCount = items.filter((item) => Boolean(item.answer)).length;

  return (
    <section className="visitor-inbox" aria-label="我的来信">
      <div className="visitor-inbox-head">
        <h2 className="ask-section-label" style={{ margin: 0 }}>
          我的来信 · 仅本机可见{repliedCount > 0 ? `（${repliedCount} 封已回）` : ""}
        </h2>
      </div>

      <ul className="visitor-letter-list">
        {items.map((item) => {
          const isNew = newReplyTokens.has(item.receiptToken);
          const isHighlighted = item.receiptToken === highlightedToken;
          const badgeClass = item.answer
            ? item.isPublic
              ? "receipt-badge"
              : "receipt-badge is-solid"
            : "receipt-badge is-muted";
          const statusLabel = item.answer
            ? item.isPublic
              ? "已回复 · 已公开"
              : "私密回信"
            : "已寄出 · 等待回信";

          return (
            <li
              key={item.receiptToken}
              className={`visitor-letter-item ${isHighlighted ? "is-highlighted" : ""}`}
            >
              <div className="visitor-letter-head">
                <div className="visitor-letter-meta">
                  <span className={badgeClass}>{statusLabel}</span>
                  {isNew ? <span className="receipt-new-dot">新</span> : null}
                  <span className="visitor-letter-date">
                    {item.answeredDateLabel || item.dateLabel}
                  </span>
                </div>
                <div className="admin-actions-inline">
                  <button
                    type="button"
                    className="admin-btn-ghost"
                    onClick={() => void handleCopyLink(item.receiptToken)}
                  >
                    {copiedToken === item.receiptToken ? "已复制链接" : "复制链接"}
                  </button>
                  <button
                    type="button"
                    className="admin-btn-ghost"
                    onClick={() => void handleRemove(item.receiptToken)}
                  >
                    移除
                  </button>
                </div>
              </div>

              <p className="qa-q">你：{item.content}</p>

              {item.answer ? (
                <div className="private-reply-body">
                  <ReplyContent answer={item.answer} />
                </div>
              ) : (
                <p className="private-reply-waiting">站长收到啦，回信后会出现在这里。</p>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
