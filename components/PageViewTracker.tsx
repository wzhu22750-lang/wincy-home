"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { trackEvent } from "@/lib/analytics-client";

export function PageViewTracker() {
  const pathname = usePathname();
  const lastTrackedRef = useRef<string>("");

  useEffect(() => {
    if (!pathname) return;
    if (pathname.startsWith("/admin")) return;
    // Individual diary views are tracked with richer metadata inside DiaryBook's Reader
    if (pathname.startsWith("/diary/") && pathname.length > "/diary/".length) return;
    if (lastTrackedRef.current === pathname) return;
    lastTrackedRef.current = pathname;
    trackEvent({ eventType: "page_view", path: pathname });
  }, [pathname]);

  return null;
}
