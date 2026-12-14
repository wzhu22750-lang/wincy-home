"use client";

import { useLayoutEffect, useRef, useState, type ReactNode } from "react";

export function GlidingTabNav({
  activeKey,
  className,
  ariaLabel,
  children,
}: {
  activeKey: string;
  className?: string;
  ariaLabel: string;
  children: ReactNode;
}) {
  const navRef = useRef<HTMLElement>(null);
  const [bar, setBar] = useState<{ left: number; width: number; ready: boolean }>({
    left: 0,
    width: 0,
    ready: false,
  });

  useLayoutEffect(() => {
    const nav = navRef.current;
    if (!nav) return;
    const activeEl = nav.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (!activeEl) {
      setBar((b) => ({ ...b, ready: false }));
      return;
    }
    const navRect = nav.getBoundingClientRect();
    const elRect = activeEl.getBoundingClientRect();
    setBar({
      left: elRect.left - navRect.left,
      width: elRect.width,
      ready: true,
    });
  }, [activeKey]);

  return (
    <nav
      ref={navRef}
      className={className ? `${className} gliding-tab-nav` : "gliding-tab-nav"}
      aria-label={ariaLabel}
    >
      {children}
      <span
        aria-hidden="true"
        className="gliding-tab-bar"
        style={{
          transform: `translate3d(${bar.left}px, 0, 0)`,
          width: `${bar.width}px`,
          opacity: bar.ready ? 1 : 0,
        }}
      />
    </nav>
  );
}
