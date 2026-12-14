"use client";

import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";
import {
  captureArticleExitRect,
  consumeArticleTurnDirection,
  consumeDiaryTitleRect,
} from "@/lib/diary-morph";
import type { DiaryEntry } from "@/lib/diary-types";
import styles from "./DiaryArticle.module.css";

export function DiaryArticle({ entry, children }: { entry: DiaryEntry; children?: ReactNode }) {
  const { id, date, place, weather, title, body, image, ink, time } = entry;
  const [y, m, d] = date.split("-").map(Number);
  const day = "日一二三四五六"[new Date(date + "T12:00:00Z").getUTCDay()];
  const articleRef = useRef<HTMLElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (!id) return;

    const onPointerDown = (e: PointerEvent) => {
      const link = (e.target as HTMLElement | null)?.closest("a[href]") as HTMLAnchorElement | null;
      if (!link) return;
      const href = link.getAttribute("href") || "";
      if (href === "/diary" || href.startsWith("/diary?")) {
        captureArticleExitRect(id, titleRef.current);
      }
    };
    document.addEventListener("pointerdown", onPointerDown, { capture: true, passive: true });

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const prev = consumeDiaryTitleRect(id);
    const turnDir = consumeArticleTurnDirection();

    if (!reduced) {
      if (prev) {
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
              { opacity: 0, transform: "translate3d(0, 14px, 0)" },
              { opacity: 1, transform: "translate3d(0, 0, 0)" },
            ],
            { duration: 420, delay: 70, easing: "cubic-bezier(0.16, 1, 0.3, 1)", fill: "backwards" },
          );
        }
      } else if (turnDir && articleRef.current) {
        const el = articleRef.current;
        if (turnDir === "random") {
          el.animate(
            [
              { opacity: 0, transform: "scale(0.965)", filter: "blur(3px)" },
              { opacity: 1, transform: "scale(1)", filter: "blur(0)" },
            ],
            { duration: 420, easing: "cubic-bezier(0.16, 1, 0.3, 1)" },
          );
        } else {
          const offset = turnDir === "next" ? 38 : -38;
          el.animate(
            [
              { opacity: 0, transform: `translate3d(${offset}px, 0, 0)`, filter: "blur(2px)" },
              { opacity: 1, transform: "translate3d(0, 0, 0)", filter: "blur(0)" },
            ],
            { duration: 400, easing: "cubic-bezier(0.16, 1, 0.3, 1)" },
          );
        }
      }
    }

    return () => {
      document.removeEventListener("pointerdown", onPointerDown, { capture: true });
    };
  }, [id]);

  // Scroll Ink Reveal: softly reveal paragraphs below the initial fold as the reader scrolls
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const container = contentRef.current;
    if (!container) return;
    const nodes = Array.from(container.querySelectorAll<HTMLElement>("p, img, svg"));
    const vh = window.innerHeight;
    const belowFold = nodes.filter((el) => el.getBoundingClientRect().top > vh * 0.92);
    if (belowFold.length === 0) return;

    belowFold.forEach((el) => {
      el.style.opacity = "0";
      el.style.transform = "translate3d(0, 14px, 0)";
      el.style.transition =
        "opacity 520ms cubic-bezier(0.16, 1, 0.3, 1), transform 520ms cubic-bezier(0.16, 1, 0.3, 1)";
    });

    const io = new IntersectionObserver(
      (entries) => {
        for (const item of entries) {
          if (item.isIntersecting) {
            const target = item.target as HTMLElement;
            target.style.opacity = "1";
            target.style.transform = "translate3d(0, 0, 0)";
            io.unobserve(target);
          }
        }
      },
      { threshold: 0.08, rootMargin: "0px 0px -24px 0px" },
    );

    belowFold.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [id]);

  return (
    <article ref={articleRef} className={styles.article}>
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
