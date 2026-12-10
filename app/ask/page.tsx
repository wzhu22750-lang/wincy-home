import Link from "next/link";
import { Suspense } from "react";
import { AskForm } from "@/components/AskForm";
import { ReplyContent } from "@/components/ReplyContent";
import { VisitorInbox } from "@/components/VisitorInbox";
import { getPublicQA } from "@/lib/data";

export const revalidate = 3600;

export default async function AskPage() {
  const qaList = await getPublicQA();

  const publicQAFallback = (
    <section aria-label="回信列表">
      <div className="ask-tabs">
        <div className="underline-tabs" data-ready="false">
          <span className="underline-tab is-active">
            公开回信{qaList.length > 0 ? ` (${qaList.length})` : ""}
          </span>
          <span className="underline-tab">私密回信 · 仅你可见</span>
        </div>
      </div>
      <ul className="qa-list">
        {qaList.length === 0 ? (
          <li className="admin-empty">还没有公开回信，欢迎留下第一条。</li>
        ) : (
          qaList.map((item) => (
            <li key={item.id} className="qa-item">
              <p className="qa-q">问：{item.question}</p>
              <ReplyContent answer={item.answer} />
              <span className="qa-meta">{item.dateLabel}</span>
            </li>
          ))
        )}
      </ul>
    </section>
  );

  return (
    <section className="view" aria-label="匿名提问箱">
      <div className="subpage">
        <header className="subpage-sticky">
          <div className="subpage-top">
            <Link className="back-btn" prefetch={true} href="/">
              ← 返回
            </Link>
            <h1 className="subpage-title">匿名提问箱</h1>
          </div>
        </header>

        <p className="ask-intro">欢迎来信^ ^</p>

        <AskForm />

        <Suspense fallback={publicQAFallback}>
          <VisitorInbox publicQA={qaList} />
        </Suspense>
      </div>
    </section>
  );
}
