"use client";

import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { ReplyContent } from "@/components/ReplyContent";
import {
  LETTER_SENT_EVENT,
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
import type { PublicQAItem, VisitorReceiptItem } from "@/lib/types";

interface VisitorInboxProps {
  publicQA: PublicQAItem[];
}

type AskBoardView = "public" | "private";

export function VisitorInbox({ publicQA }: VisitorInboxProps) {
  const searchParams = useSearchParams();
  const urlReceiptParam = searchParams.get("r") || searchParams.get("receipt");
  const tabParam = searchParams.get("tab");

  const [activeView, setActiveView] = useState<AskBoardView>(() =>
    urlReceiptParam || tabParam === "private" ? "private" : "public",
  );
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
        setActiveView("private");
      }
    } else if (tabParam === "private") {
      setActiveView("private");
    }
    void loadReceipts();
  }, [urlReceiptParam, tabParam, loadReceipts]);

  useEffect(() => {
    const handleUpdate = () => {
      void loadReceipts();
    };
    const handleSent = () => {
      setActiveView("private");
    };
    window.addEventListener(RECEIPTS_UPDATED_EVENT, handleUpdate);
    window.addEventListener("storage", handleUpdate);
    window.addEventListener(LETTER_SENT_EVENT, handleSent);
    return () => {
      window.removeEventListener(RECEIPTS_UPDATED_EVENT, handleUpdate);
      window.removeEventListener("storage", handleUpdate);
      window.removeEventListener(LETTER_SENT_EVENT, handleSent);
    };
  }, [loadReceipts]);

  const privateItems = items.filter((item) => !item.isPublic);
  const publicOwnCount = items.filter((item) => item.isPublic).length;
  const hasUnreadPrivate = privateItems.some((item) =>
    newReplyTokens.has(item.receiptToken),
  );

  useEffect(() => {
    if (activeView === "private" && privateItems.length > 0) {
      markRepliesSeen(privateItems);
    }
  }, [activeView, privateItems]);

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

  return (
    <section aria-label="回信列表">
      <div className="ask-tabs" role="tablist" aria-label="回信分类">
        <button
          type="button"
          role="tab"
          aria-selected={activeView === "public"}
          className={`ask-tab ${activeView === "public" ? "is-active" : ""}`}
          onClick={() => setActiveView("public")}
        >
          公开回信{publicQA.length > 0 ? ` (${publicQA.length})` : ""}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeView === "private"}
          className={`ask-tab ${activeView === "private" ? "is-active" : ""}`}
          onClick={() => setActiveView("private")}
        >
          私密回信 · 仅你可见
          {privateItems.length > 0 ? ` (${privateItems.length})` : ""}
          {hasUnreadPrivate ? <span className="receipt-new-dot"> · 新</span> : null}
        </button>
      </div>

      {activeView === "public" ? (
        <ul className="qa-list">
          {publicQA.length === 0 ? (
            <li className="admin-empty">还没有公开回信，欢迎留下第一条。</li>
          ) : (
            publicQA.map((item) => (
              <li key={item.id} className="qa-item">
                <p className="qa-q">问：{item.question}</p>
                <ReplyContent answer={item.answer} />
                <span className="qa-meta">{item.dateLabel}</span>
              </li>
            ))
          )}
        </ul>
      ) : loading && items.length === 0 ? (
        <p className="admin-empty">正在读取本机来信……</p>
      ) : privateItems.length === 0 ? (
        <div className="private-empty-note">
          <p>你寄出的信与站长的私密回信会自动留在这里（仅当前浏览器可见）。</p>
          {publicOwnCount > 0 ? (
            <button
              type="button"
              className="note-inline-btn"
              onClick={() => setActiveView("public")}
            >
              你有 {publicOwnCount} 封来信已获公开回复，去「公开回信」查看 →
            </button>
          ) : null}
        </div>
      ) : (
        <div className="visitor-inbox">
          <ul className="visitor-letter-list">
            {privateItems.map((item) => {
              const isNew = newReplyTokens.has(item.receiptToken);
              const isHighlighted = item.receiptToken === highlightedToken;
              const badgeClass = item.answer ? "receipt-badge is-solid" : "receipt-badge is-muted";
              const statusLabel = item.answer ? "站长私密回信" : "已寄出 · 等待回信";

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
          {publicOwnCount > 0 ? (
            <div className="private-public-pointer">
              <button
                type="button"
                className="note-inline-btn"
                onClick={() => setActiveView("public")}
              >
                另有 {publicOwnCount} 封来信已获公开回复，去「公开回信」查看 →
              </button>
            </div>
          ) : null}
        </div>
      )}
    </section>
  );
}
