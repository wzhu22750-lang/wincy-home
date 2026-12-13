import { Suspense } from "react";
import { AskForm } from "@/components/AskForm";
import { ReplyContent } from "@/components/ReplyContent";
import { SplitPageShell } from "@/components/SplitPageShell";
import shell from "@/components/SplitPageShell.module.css";
import { VisitorInbox } from "@/components/VisitorInbox";
import { getPublicQA, getSiteSettings } from "@/lib/data";

export const revalidate = 3600;

export default async function AskPage() {
  const [qaList, settings] = await Promise.all([
    getPublicQA(),
    getSiteSettings(),
  ]);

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

  const sidebarBottom = (
    <>
      <hr className={shell.sideDivider} />

      <p className={shell.sideMuted}>已公开 {qaList.length} 封回信</p>

      <div className={shell.desktopOnly}>
        <hr className={shell.sideDivider} />

        <section className={shell.sideBlock} aria-labelledby="ask-compose-heading">
          <h2 id="ask-compose-heading" className={shell.sideLabel}>
            匿名提问 / Ask
          </h2>
          <div className={shell.sideAskForm}>
            <AskForm />
          </div>
        </section>
      </div>
    </>
  );

  const mobileAskDrawer = (
    <details className={shell.mobileAskDrawer}>
      <summary>写一封匿名来信</summary>
      <div className={shell.sideAskForm}>
        <AskForm />
      </div>
    </details>
  );

  return (
    <SplitPageShell
      activeNav="ask"
      subtitlePrefix="匿名提问箱 / Ask"
      settings={settings}
      ariaLabel="匿名提问箱"
      mobileTopExtra={mobileAskDrawer}
      sidebarBottom={sidebarBottom}
    >
      <Suspense fallback={publicQAFallback}>
        <VisitorInbox publicQA={qaList} />
      </Suspense>
    </SplitPageShell>
  );
}
