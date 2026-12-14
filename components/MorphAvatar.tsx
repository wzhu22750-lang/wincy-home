"use client";

import { useLayoutEffect, useRef } from "react";

interface SavedRect {
  left: number;
  top: number;
  width: number;
  height: number;
  ts: number;
}

const savedRects = new Map<string, SavedRect>();

function useFlipMorph<T extends HTMLElement>(slot: string) {
  const ref = useRef<T>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;

    const recordRect = () => {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) {
        savedRects.set(slot, {
          left: r.left,
          top: r.top,
          width: r.width,
          height: r.height,
          ts: Date.now(),
        });
      }
    };

    const prev = savedRects.get(slot);
    const next = el.getBoundingClientRect();
    if (
      prev &&
      next.width > 0 &&
      next.height > 0 &&
      Date.now() - prev.ts < 3000 &&
      !window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      savedRects.delete(slot);
      const dx = prev.left - next.left;
      const dy = prev.top - next.top;
      const scale = prev.height / next.height;
      if (Math.abs(dx) > 1 || Math.abs(dy) > 1 || Math.abs(scale - 1) > 0.02) {
        el.style.transformOrigin = "0 0";
        el.style.willChange = "transform";
        const anim = el.animate(
          [
            { transform: `translate3d(${dx}px, ${dy}px, 0) scale(${scale})` },
            { transform: "translate3d(0, 0, 0) scale(1)" },
          ],
          {
            duration: 580,
            easing: "cubic-bezier(0.16, 1, 0.3, 1)",
          },
        );
        anim.onfinish = () => {
          el.style.willChange = "";
        };
      }
    }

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
  }, [slot]);

  return ref;
}

export function MorphAvatar({
  className,
  alt,
  fetchPriority,
}: {
  className?: string;
  alt: string;
  fetchPriority?: "high" | "low" | "auto";
}) {
  const imgRef = useFlipMorph<HTMLImageElement>("wincy-avatar");

  function handlePointerMove(e: React.PointerEvent<HTMLImageElement>) {
    if (e.pointerType !== "mouse") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const img = imgRef.current;
    if (!img) return;
    const r = img.getBoundingClientRect();
    const nx = (e.clientX - r.left) / r.width - 0.5;
    const ny = (e.clientY - r.top) / r.height - 0.5;
    img.style.transition = "transform 150ms cubic-bezier(0.22, 1, 0.36, 1)";
    img.style.transform = `perspective(420px) translate3d(${(nx * 8).toFixed(2)}px, ${(ny * 8).toFixed(2)}px, 0) rotateX(${(-ny * 10).toFixed(2)}deg) rotateY(${(nx * 10).toFixed(2)}deg) scale(1.05)`;
  }

  function handlePointerLeave() {
    const img = imgRef.current;
    if (!img) return;
    img.style.transition = "transform 480ms cubic-bezier(0.16, 1, 0.3, 1)";
    img.style.transform = "";
  }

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
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
      />
    </picture>
  );
}

export function MorphName({
  as = "h1",
  className,
  children,
}: {
  as?: "h1" | "span";
  className?: string;
  children: string;
}) {
  const ref = useFlipMorph<HTMLHeadingElement>("wincy-name");
  if (as === "span") {
    return (
      <span ref={ref} className={className} style={{ display: "inline-block" }}>
        {children}
      </span>
    );
  }
  return (
    <h1 ref={ref} className={className}>
      {children}
    </h1>
  );
}
