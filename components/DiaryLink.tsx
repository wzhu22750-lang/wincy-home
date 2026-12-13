"use client";

import Link from "next/link";
import type { ReactNode } from "react";

// Only for navigation within the already-loaded diary. Direct URLs and
// modifier-clicks still use the server routes and their visibility checks.
export function openDiary(href: string) {
  const diaryOrigin = location.pathname === "/diary"
    ? {
        month: document.querySelector<HTMLSelectElement>(".diary-index select")?.value,
        scroll: window.scrollY,
      }
    : window.history.state?.diaryOrigin;
  window.history.pushState({ diaryOrigin }, "", href);
}

export function DiaryLink({ href, children, className }: {
  href: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <Link
      href={href}
      className={className}
      prefetch={false}
      onNavigate={(e) => {
        e.preventDefault();
        openDiary(href);
      }}
    >
      {children}
    </Link>
  );
}
