export const RECEIPTS_STORAGE_KEY = "wincy_receipts_v1";
export const RECEIPTS_SEEN_KEY = "wincy_receipts_seen_v1";
export const RECEIPTS_UPDATED_EVENT = "wincy:receipts-updated";
export const LETTER_SENT_EVENT = "wincy:letter-sent";
export const MAX_STORED_RECEIPTS = 50;

export function notifyLetterSent(): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(LETTER_SENT_EVENT));
}

export function parseReceiptInput(input: string): string | null {
  const trimmed = input.trim();
  if (/^[0-9A-Za-z]{37}$/.test(trimmed)) {
    return trimmed;
  }
  const match = trimmed.match(/[?&](?:r|receipt)=([0-9A-Za-z]{37})(?:[&#]|$)/);
  return match ? match[1] : null;
}

export function getStoredReceiptTokens(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(RECEIPTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];

    const seen = new Set<string>();
    const tokens: string[] = [];
    for (const entry of parsed) {
      const candidate =
        typeof entry === "string"
          ? entry
          : entry && typeof entry === "object" && "token" in entry && typeof entry.token === "string"
            ? entry.token
            : null;
      if (!candidate) continue;
      const valid = parseReceiptInput(candidate);
      if (!valid || seen.has(valid)) continue;
      seen.add(valid);
      tokens.push(valid);
      if (tokens.length >= MAX_STORED_RECEIPTS) break;
    }
    return tokens;
  } catch {
    return [];
  }
}

function writeStoredReceiptTokens(tokens: string[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      RECEIPTS_STORAGE_KEY,
      JSON.stringify(tokens.slice(0, MAX_STORED_RECEIPTS)),
    );
    window.dispatchEvent(new CustomEvent(RECEIPTS_UPDATED_EVENT));
  } catch {
    // Ignore storage quota or private browsing errors.
  }
}

export function saveReceiptToken(rawToken: string): string | null {
  const valid = parseReceiptInput(rawToken);
  if (!valid) return null;
  const existing = getStoredReceiptTokens().filter((t) => t !== valid);
  writeStoredReceiptTokens([valid, ...existing].slice(0, MAX_STORED_RECEIPTS));
  return valid;
}

export function removeStoredReceiptToken(token: string): void {
  const remaining = getStoredReceiptTokens().filter((t) => t !== token);
  writeStoredReceiptTokens(remaining);
}

export function syncReceiptTokens(serverTokens: string[]): void {
  if (typeof window === "undefined" || serverTokens.length === 0) return;
  const existing = getStoredReceiptTokens();
  const seen = new Set<string>();
  const merged: string[] = [];

  for (const raw of [...existing, ...serverTokens]) {
    const valid = parseReceiptInput(raw);
    if (!valid || seen.has(valid)) continue;
    seen.add(valid);
    merged.push(valid);
    if (merged.length >= MAX_STORED_RECEIPTS) break;
  }

  const unchanged =
    merged.length === existing.length && merged.every((tok, i) => tok === existing[i]);
  if (unchanged) return;

  try {
    window.localStorage.setItem(RECEIPTS_STORAGE_KEY, JSON.stringify(merged));
  } catch {
    // Ignore storage quota or private browsing errors.
  }
}

export function getSeenRepliesMap(): Record<string, string> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(RECEIPTS_SEEN_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const result: Record<string, string> = {};
    for (const [key, val] of Object.entries(parsed)) {
      if (typeof val === "string") {
        result[key] = val;
      }
    }
    return result;
  } catch {
    return {};
  }
}

export function markRepliesSeen(
  items: Array<{ receiptToken: string; answeredAt: string | null }>,
): void {
  if (typeof window === "undefined") return;
  try {
    const current = getSeenRepliesMap();
    let changed = false;
    for (const item of items) {
      if (item.answeredAt && current[item.receiptToken] !== item.answeredAt) {
        current[item.receiptToken] = item.answeredAt;
        changed = true;
      }
    }
    if (changed) {
      window.localStorage.setItem(RECEIPTS_SEEN_KEY, JSON.stringify(current));
    }
  } catch {
    // Ignore storage quota or private browsing errors.
  }
}

export function buildReceiptUrl(token: string): string {
  const path = `/ask?r=${encodeURIComponent(token)}`;
  if (typeof window === "undefined") return path;
  return `${window.location.origin}${path}`;
}
