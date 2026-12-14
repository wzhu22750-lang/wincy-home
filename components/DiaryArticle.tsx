"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";
import { captureArticleExitRect, consumeDiaryTitleRect } from "@/lib/diary-morph";
import type { DiaryEntry } from "@/lib/diary-types";
import styles from "./DiaryArticle.module.css";

export function DiaryArticle({ entry, children }: { entry: DiaryEntry; children?: ReactNode }) {
  const { id, date, place, weather, title, body, image, ink, time } = entry;
  const [y, m, d] = date.split("-").map(Number);
  const day = "日一二三四五六"[new Date(date + "T12:00:00Z").getUTCDay()];
  const titleRef = useRef<HTMLHeadingElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (!id) return;

    // Capture title rect when clicking any link returning to the diary directory
    const onPointerDown = (e: PointerEvent) => {
      const link = (e.target as HTMLElement | null)?.closest("a[href]") as HTMLAnchorElement | null;
      if (!link) return;
      const href = link.getAttribute("href") || "";
      if (href === "/diary" || href.startsWith("/diary?")) {
        captureArticleExitRect(id, titleRef.current);
      }
    };
    document.addEventListener("pointerdown", onPointerDown, { capture: true, passive: true });

    const prev = consumeDiaryTitleRect(id);
    if (prev && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const h1 = titleRef.current;
      if (h1) {
        const next = h1.getBoundingClientRect();
        if (next.width > 0 && next.height > 0) {
          const dx = prev.left - next.left;
          const dy = prev.top - next.top;
          const scale = Math.max(0.65, Math.min(1.4, prev.height / next.height));
          h1.style.transformOrigin = "0 0";
          h1.style.willChange = "transform";
          const anim = h1.animate(
            [
              { transform: `translate3d(${dx}px, ${dy}px, 0) scale(${scale})` },
              { transform: "translate3d(0, 0, 0) scale(1)" },
            ],
            { duration: 480, easing: "cubic-bezier(0.16, 1, 0.3, 1)" },
          );
          anim.onfinish = () => {
            h1.style.willChange = "";
          };
        }
      }

      const content = contentRef.current;
      if (content) {
        content.animate(
          [
            { opacity: 0, transform: "translate3d(0, 12px, 0)" },
            { opacity: 1, transform: "translate3d(0, 0, 0)" },
          ],
          { duration: 380, delay: 70, easing: "cubic-bezier(0.16, 1, 0.3, 1)", fill: "backwards" },
        );
      }
    }

    return () => {
      document.removeEventListener("pointerdown", onPointerDown, { capture: true });
    };
  }, [id]);

  return (
    <article className={styles.article}>
      <header>
        {date && (
          <time dateTime={date}>
            {y} 年 {m} 月 {d} 日　星期{day}
          </time>
        )}
        <div>{[place, weather].filter(Boolean).join(" · ")}</div>
        {title && <h1 ref={titleRef}>{title}</h1>}
      </header>
      <div ref={contentRef}>
        {body
          .trim()
          .split(/\n{2,}/)
          .filter(Boolean)
          .map((p, i) => (
            <p key={i}>{p}</p>
          ))}
        {image && <img src={image} alt="日记配图" />}
        {ink && (
          <svg viewBox={`0 ${ink.y} ${ink.w} ${ink.h}`} role="img" aria-label="亲笔手写">
            {ink.paths.map((path, i) => (
              <path key={i} d={path} fill="currentColor" />
            ))}
          </svg>
        )}
        {children}
      </div>
      <footer>
        <span>Wincy</span>
        <time>{time}</time>
      </footer>
    </article>
  );
}
