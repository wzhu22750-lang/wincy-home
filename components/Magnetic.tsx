"use client";

import { useRef, type ReactNode } from "react";

export function Magnetic({
  children,
  strength = 5,
  className,
}: {
  children: ReactNode;
  strength?: number;
  className?: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);

  function handlePointerMove(e: React.PointerEvent<HTMLSpanElement>) {
    if (e.pointerType !== "mouse") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const nx = (e.clientX - r.left) / r.width - 0.5;
    const ny = (e.clientY - r.top) / r.height - 0.5;
    el.style.transition = "transform 150ms cubic-bezier(0.22, 1, 0.36, 1)";
    el.style.transform = `translate3d(${(nx * strength * 2).toFixed(2)}px, ${(ny * strength * 2).toFixed(2)}px, 0)`;
  }

  function handlePointerLeave() {
    const el = ref.current;
    if (!el) return;
    el.style.transition = "transform 480ms cubic-bezier(0.16, 1, 0.3, 1)";
    el.style.transform = "";
  }

  return (
    <span
      ref={ref}
      className={className}
      style={{ display: "inline-flex", alignItems: "center", willChange: "transform" }}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
    >
      {children}
    </span>
  );
}
