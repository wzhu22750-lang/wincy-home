"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";

export interface UnderlineTabOption<T extends string> {
  key: T;
  label: ReactNode;
}

interface UnderlineTabsProps<T extends string> {
  options: ReadonlyArray<UnderlineTabOption<T>>;
  value: T;
  onChange: (next: T) => void;
  ariaLabel?: string;
  size?: "md" | "sm";
  className?: string;
}

export function UnderlineTabs<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  size = "md",
  className,
}: UnderlineTabsProps<T>) {
  const listRef = useRef<HTMLDivElement | null>(null);
  const btnRefs = useRef<Partial<Record<T, HTMLButtonElement | null>>>({});
  const hasMeasuredRef = useRef(false);

  const [indicator, setIndicator] = useState<{ left: number; width: number }>({
    left: 0,
    width: 0,
  });
  const [ready, setReady] = useState(false);
  const [animate, setAnimate] = useState(false);

  const measure = useCallback(() => {
    const activeBtn = btnRefs.current[value];
    if (!activeBtn) return;
    const left = activeBtn.offsetLeft;
    const width = activeBtn.offsetWidth;
    setIndicator((prev) =>
      prev.left === left && prev.width === width ? prev : { left, width },
    );

    if (!hasMeasuredRef.current) {
      hasMeasuredRef.current = true;
      setReady(true);
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          setAnimate(true);
        });
      });
    }
  }, [value]);

  useEffect(() => {
    measure();
  }, [measure, options]);

  useEffect(() => {
    const listEl = listRef.current;
    if (!listEl) return;

    let cancelled = false;
    const onResize = () => {
      if (!cancelled) measure();
    };

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      ro = new ResizeObserver(onResize);
      ro.observe(listEl);
    } else {
      window.addEventListener("resize", onResize);
    }

    if (typeof document !== "undefined" && document.fonts?.ready) {
      void document.fonts.ready.then(onResize);
    }

    return () => {
      cancelled = true;
      if (ro) {
        ro.disconnect();
      } else {
        window.removeEventListener("resize", onResize);
      }
    };
  }, [measure]);

  return (
    <div
      ref={listRef}
      className={`underline-tabs ${size === "sm" ? "is-sm" : ""} ${className || ""}`}
      role="tablist"
      aria-label={ariaLabel}
      data-ready={ready ? "true" : "false"}
    >
      {options.map((opt) => {
        const isActive = opt.key === value;
        return (
          <button
            key={opt.key}
            ref={(el) => {
              btnRefs.current[opt.key] = el;
            }}
            type="button"
            role="tab"
            aria-selected={isActive}
            className={`underline-tab ${size === "sm" ? "is-sm" : ""} ${isActive ? "is-active" : ""}`}
            onClick={() => onChange(opt.key)}
          >
            {opt.label}
          </button>
        );
      })}
      <span
        aria-hidden="true"
        className={`underline-glider ${ready ? "is-ready" : ""} ${animate ? "is-animated" : ""}`}
        style={{
          width: `${indicator.width}px`,
          transform: `translate3d(${indicator.left}px, 0, 0)`,
        }}
      />
    </div>
  );
}
