"use client";

export type AnalyticsEventType =
  | "page_view"
  | "diary_view"
  | "diary_leave"
  | "diary_complete"
  | "unlock_ok"
  | "unlock_fail"
  | "note_submit"
  | "letter_submit";

const VID_KEY = "wincy_vid";
const SID_KEY = "wincy_sid";

let memoryVid: string | null = null;
let memorySid: string | null = null;
let pendingEntrySrc: { src: string; ts: number } | null = null;

function randomId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID().replaceAll("-", "");
  }
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;
}

function getVisitorId(): string {
  if (memoryVid) return memoryVid;
  try {
    const existing = localStorage.getItem(VID_KEY);
    if (existing && existing.length >= 8) {
      memoryVid = existing;
      return existing;
    }
    const fresh = randomId();
    localStorage.setItem(VID_KEY, fresh);
    memoryVid = fresh;
    return fresh;
  } catch {
    memoryVid = randomId();
    return memoryVid;
  }
}

function getSessionId(): string {
  if (memorySid) return memorySid;
  try {
    const existing = sessionStorage.getItem(SID_KEY);
    if (existing && existing.length >= 8) {
      memorySid = existing;
      return existing;
    }
    const fresh = randomId();
    sessionStorage.setItem(SID_KEY, fresh);
    memorySid = fresh;
    return fresh;
  } catch {
    memorySid = randomId();
    return memorySid;
  }
}

function getExternalReferrer(): string | undefined {
  if (typeof document === "undefined" || !document.referrer) return undefined;
  try {
    const ref = new URL(document.referrer);
    if (ref.hostname === window.location.hostname) return undefined;
    return ref.hostname;
  } catch {
    return undefined;
  }
}

export function setEntrySource(src: string) {
  pendingEntrySrc = { src, ts: Date.now() };
}

export function consumeEntrySource(): string | undefined {
  if (!pendingEntrySrc) return undefined;
  const hit = pendingEntrySrc;
  pendingEntrySrc = null;
  if (Date.now() - hit.ts > 5000) return undefined;
  return hit.src;
}

export function trackEvent(input: {
  eventType: AnalyticsEventType;
  path?: string;
  diaryId?: string;
  entrySrc?: string;
  durationMs?: number;
  maxScroll?: number;
}) {
  if (typeof window === "undefined") return;
  const path = input.path || window.location.pathname || "/";
  if (path.startsWith("/admin")) return;

  const payload = {
    visitorId: getVisitorId(),
    sessionId: getSessionId(),
    eventType: input.eventType,
    path,
    diaryId: input.diaryId,
    entrySrc: input.entrySrc,
    referrer: getExternalReferrer(),
    device: window.innerWidth <= 720 ? "mobile" : "desktop",
    durationMs: input.durationMs,
    maxScroll: input.maxScroll,
  };

  fetch("/api/analytics", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    keepalive: true,
  }).catch(() => {});
}
