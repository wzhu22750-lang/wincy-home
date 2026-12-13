import type { ReactNode } from "react";
import type { DiaryEntry } from "@/lib/diary-types";
import styles from "./DiaryArticle.module.css";

export function DiaryArticle({ entry, children }: { entry: DiaryEntry; children?: ReactNode }) {
  const { date, place, weather, title, body, image, ink, time } = entry;
  const [y, m, d] = date.split("-").map(Number);
  const day = "日一二三四五六"[new Date(date + "T12:00:00Z").getUTCDay()];
  return (
    <article className={styles.article}>
      <header>
        {date && (
          <time dateTime={date}>
            {y} 年 {m} 月 {d} 日　星期{day}
          </time>
        )}
        <div>{[place, weather].filter(Boolean).join(" · ")}</div>
        {title && <h1>{title}</h1>}
      </header>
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
      <footer>
        <span>Wincy</span>
        <time>{time}</time>
      </footer>
    </article>
  );
}
