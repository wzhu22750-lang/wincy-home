import Link from "next/link";
import { AskForm } from "@/components/AskForm";
import { getPublicQA } from "@/lib/data";

export const dynamic = "force-dynamic";

export default async function AskPage() {
  const qaList = await getPublicQA();

  return (
    <section className="view" aria-label="匿名提问箱">
      <div className="subpage">
        <div className="subpage-top">
          <Link className="back-btn" href="/">
            ← 返回
          </Link>
          <h1 className="subpage-title">匿名提问箱</h1>
        </div>

        <p className="ask-intro">
          欢迎来信^ ^
        </p>

        <AskForm />

        <ul className="qa-list">
          {qaList.length === 0 ? (
            <li className="admin-empty">还没有公开的问答，欢迎留下第一条。</li>
          ) : (
            qaList.map((item) => (
              <li key={item.id} className="qa-item">
                <p className="qa-q">问：{item.question}</p>
                <p className="qa-a">{item.answer}</p>
                <span className="qa-meta">{item.dateLabel}</span>
              </li>
            ))
          )}
        </ul>
      </div>
    </section>
  );
}
