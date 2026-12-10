export const REPLY_PAYLOAD_PREFIX = "__WINCY_REPLY_V1__";

export type ReplyFontStyle = "serif" | "hand";

export interface ReplyInkData {
  w: number;
  y: number;
  h: number;
  paths: string[];
}

export interface ParsedReply {
  text: string;
  font: ReplyFontStyle;
  ink: ReplyInkData | null;
  hasContent: boolean;
}

const SAFE_SVG_PATH_RE = /^[MLQZ0-9., -]+$/;

export function sanitizeInkData(raw: unknown): ReplyInkData | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const candidate = raw as Record<string, unknown>;

  const w = Number(candidate.w);
  const y = Number(candidate.y);
  const h = Number(candidate.h);
  if (
    !Number.isFinite(w) ||
    !Number.isFinite(y) ||
    !Number.isFinite(h) ||
    w < 100 ||
    w > 2000 ||
    y < -100 ||
    y > 4000 ||
    h < 20 ||
    h > 4000
  ) {
    return null;
  }

  if (!Array.isArray(candidate.paths)) return null;
  if (candidate.paths.length === 0 || candidate.paths.length > 400) return null;

  const paths: string[] = [];
  for (const entry of candidate.paths) {
    if (typeof entry !== "string") return null;
    const trimmed = entry.trim();
    if (!trimmed || trimmed.length > 8000 || !SAFE_SVG_PATH_RE.test(trimmed)) {
      return null;
    }
    paths.push(trimmed);
  }

  return {
    w: Math.round(w * 10) / 10,
    y: Math.round(y * 10) / 10,
    h: Math.round(h * 10) / 10,
    paths,
  };
}

export function parseReplyContent(raw?: string | null): ParsedReply {
  if (!raw || !raw.trim()) {
    return { text: "", font: "serif", ink: null, hasContent: false };
  }

  if (raw.startsWith(REPLY_PAYLOAD_PREFIX)) {
    try {
      const jsonStr = raw.slice(REPLY_PAYLOAD_PREFIX.length);
      const parsed = JSON.parse(jsonStr) as Record<string, unknown>;
      const text = typeof parsed.text === "string" ? parsed.text.trim() : "";
      const font: ReplyFontStyle = parsed.font === "hand" ? "hand" : "serif";
      const ink = sanitizeInkData(parsed.ink);
      return {
        text,
        font,
        ink,
        hasContent: Boolean(text || ink),
      };
    } catch {
      return { text: "", font: "serif", ink: null, hasContent: false };
    }
  }

  const trimmed = raw.trim();
  return {
    text: trimmed,
    font: "serif",
    ink: null,
    hasContent: Boolean(trimmed),
  };
}

export function serializeReplyContent(input: {
  text?: string | null;
  font?: ReplyFontStyle;
  ink?: ReplyInkData | null;
}): string | null {
  const text = typeof input.text === "string" ? input.text.trim() : "";
  const ink = sanitizeInkData(input.ink);
  const font: ReplyFontStyle = input.font === "hand" ? "hand" : "serif";

  if (!text && !ink) {
    return null;
  }

  if (text && !ink && font === "serif") {
    return text;
  }

  return (
    REPLY_PAYLOAD_PREFIX +
    JSON.stringify({
      v: 1,
      text,
      font,
      ink,
    })
  );
}
