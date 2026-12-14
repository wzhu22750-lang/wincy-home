export interface DiaryTitleRect {
  id: string;
  left: number;
  top: number;
  height: number;
  ts: number;
}

let toArticleRect: DiaryTitleRect | null = null;
let toDirectoryRect: DiaryTitleRect | null = null;

function measure(id: string, el: HTMLElement | null): DiaryTitleRect | null {
  if (!el) return null;
  const r = el.getBoundingClientRect();
  if (r.width <= 0 || r.height <= 0) return null;
  return { id, left: r.left, top: r.top, height: r.height, ts: Date.now() };
}

export function captureDiaryTitleRect(id: string, el: HTMLElement | null) {
  toArticleRect = measure(id, el);
}

export function consumeDiaryTitleRect(id: string): DiaryTitleRect | null {
  if (!toArticleRect) return null;
  const hit = toArticleRect;
  toArticleRect = null;
  if (hit.id !== id || Date.now() - hit.ts > 2000) return null;
  return hit;
}

export function captureArticleExitRect(id: string, el: HTMLElement | null) {
  toDirectoryRect = measure(id, el);
}

export function consumeArticleExitRect(id: string): DiaryTitleRect | null {
  if (!toDirectoryRect) return null;
  if (toDirectoryRect.id !== id) return null;
  const hit = toDirectoryRect;
  toDirectoryRect = null;
  if (Date.now() - hit.ts > 2000) return null;
  return hit;
}
