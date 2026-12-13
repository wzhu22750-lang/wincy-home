export interface DiaryTitleRect {
  id: string;
  left: number;
  top: number;
  height: number;
  ts: number;
}

let pendingTitleRect: DiaryTitleRect | null = null;

export function captureDiaryTitleRect(id: string, el: HTMLElement | null) {
  if (!el) return;
  const r = el.getBoundingClientRect();
  if (r.width > 0 && r.height > 0) {
    pendingTitleRect = {
      id,
      left: r.left,
      top: r.top,
      height: r.height,
      ts: Date.now(),
    };
  }
}

export function consumeDiaryTitleRect(id: string): DiaryTitleRect | null {
  if (!pendingTitleRect) return null;
  const hit = pendingTitleRect;
  pendingTitleRect = null;
  if (hit.id !== id || Date.now() - hit.ts > 2000) return null;
  return hit;
}
