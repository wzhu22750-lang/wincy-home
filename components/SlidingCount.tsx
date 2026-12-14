"use client";

import { useEffect, useRef, useState } from "react";

export function SlidingCount({ value }: { value: number }) {
  const [display, setDisplay] = useState(value);
  const prevRef = useRef<number | null>(null);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setDisplay(value);
      prevRef.current = value;
      return;
    }
    const startVal = prevRef.current ?? Math.max(0, Math.round(value * 0.65));
    prevRef.current = value;
    if (startVal === value) return;

    const duration = 560;
    const startTime = performance.now();
    let raf = 0;

    const tick = (now: number) => {
      const t = Math.min(1, (now - startTime) / duration);
      // easeOutExpo
      const eased = t === 1 ? 1 : 1 - Math.pow(2, -10 * t);
      setDisplay(Math.round(startVal + (value - startVal) * eased));
      if (t < 1) raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value]);

  return <span style={{ fontVariantNumeric: "tabular-nums" }}>{display}</span>;
}
