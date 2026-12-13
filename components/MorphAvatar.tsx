"use client";

import { useLayoutEffect, useRef } from "react";

interface SavedRect {
  left: number;
  top: number;
  width: number;
  ts: number;
}

let savedAvatarRect: SavedRect | null = null;

export function MorphAvatar({
  className,
  alt,
  fetchPriority,
}: {
  className?: string;
  alt: string;
  fetchPriority?: "high" | "low" | "auto";
}) {
  const imgRef = useRef<HTMLImageElement>(null);

  useLayoutEffect(() => {
    const img = imgRef.current;
    if (!img) return;

    const recordRect = () => {
      const r = img.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) {
        savedAvatarRect = { left: r.left, top: r.top, width: r.width, ts: Date.now() };
      }
    };

    // Animate from previous page's avatar position if recently captured.
    // Only the visible avatar (width > 0) consumes the saved rect.
    const prev = savedAvatarRect;
    const next = img.getBoundingClientRect();
    if (
      prev &&
      next.width > 0 &&
      next.height > 0 &&
      Date.now() - prev.ts < 3000 &&
      !window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      savedAvatarRect = null;
      const dx = prev.left - next.left;
      const dy = prev.top - next.top;
      const scale = prev.width / next.width;
      if (Math.abs(dx) > 1 || Math.abs(dy) > 1 || Math.abs(scale - 1) > 0.02) {
        img.style.transformOrigin = "0 0";
        img.style.willChange = "transform";
        const anim = img.animate(
          [
            { transform: `translate3d(${dx}px, ${dy}px, 0) scale(${scale})` },
            { transform: "translate3d(0, 0, 0) scale(1)" },
          ],
          {
            duration: 380,
            easing: "cubic-bezier(0.22, 1, 0.36, 1)",
          },
        );
        anim.onfinish = () => {
          img.style.willChange = "";
        };
      }
    }

    // Record current avatar rect on any internal link click (zero navigation blocking)
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest("a[href^='/']")) {
        recordRect();
      }
    };
    document.addEventListener("pointerdown", onPointerDown, { capture: true, passive: true });
    return () => {
      document.removeEventListener("pointerdown", onPointerDown, { capture: true });
    };
  }, []);

  return (
    <picture>
      <source srcSet="/avatar.webp" type="image/webp" />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        ref={imgRef}
        className={className}
        src="/avatar.png"
        alt={alt}
        width={375}
        height={534}
        fetchPriority={fetchPriority}
        decoding="async"
      />
    </picture>
  );
}
