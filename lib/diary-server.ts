import { unstable_cache } from "next/cache";
import { getAdminSupabase } from "./admin-auth";
import { CACHE_TAG_DIARY } from "./cache-tags";
import type { DiaryEntry, DiaryListing, DiarySummary, PublicDiary } from "./diary-types";
import { sanitizeInkData } from "./reply-format";

export const diaryId = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
export const entryFields = "id,date,time,title,body,place,weather,image,ink,mode,revision";

export function parseEntry(input: unknown): DiaryEntry | null {
  if (!input || typeof input !== "object") return null;
  const e = input as DiaryEntry;
  const limits = { title: 100, body: 50000, place: 60, weather: 20 };
  for (const key of Object.keys(limits) as (keyof typeof limits)[]) {
    if (typeof e[key] !== "string" || e[key].length > limits[key] || e[key].includes("\0"))
      return null;
  }
  if (
    typeof e.date !== "string" ||
    !/^[1-9]\d{3}-\d\d-\d\d$/.test(e.date) ||
    !Number.isFinite(Date.parse(e.date)) ||
    new Date(e.date).toISOString().slice(0, 10) !== e.date ||
    typeof e.time !== "string" ||
    !/^([01]\d|2[0-3]):[0-5]\d$/.test(e.time) ||
    !["public", "locked", "private", "draft"].includes(e.mode) ||
    typeof e.id !== "string" ||
    !Number.isSafeInteger(e.revision) ||
    (e.id ? !diaryId.test(e.id) || e.revision < 1 : e.revision !== 0)
  )
    return null;

  if (
    e.image !== null &&
    (typeof e.image !== "string" ||
      e.image.length > 2097152 ||
      !/^data:image\/jpeg;base64,\/9j\/[a-zA-Z0-9+/]+=*$/.test(e.image))
  )
    return null;
  const ink = sanitizeInkData(e.ink);
  if (e.ink !== null && !ink) return null;
  const { id, date, time, title, body, place, weather, image, mode, revision } = e;
  return { id, date, time, title, body, place, weather, image, ink, mode, revision };
}

// Project columns before fetching. Neither attachments nor private text enter the directory.
async function pages<T>(fields: string, mode?: "public" | "locked" | "visible", mediaOnly = false): Promise<T[]> {
  const db = getAdminSupabase();
  if (!db) throw new Error("Diary database unavailable");
  const rows: T[] = [];
  const size = 200;
  for (let offset = 0; ; offset += size) {
    let query = db.from("diary_entries").select(fields);
    if (mode === "visible") query = query.in("mode", ["public", "locked"]);
    else if (mode) query = query.eq("mode", mode);
    if (mediaOnly) query = query.or("image.not.is.null,ink.not.is.null");
    const { data, error } = await query
      .order("date", { ascending: false })
      .order("time", { ascending: false })
      .order("id", { ascending: false })
      .range(offset, offset + size - 1);
    if (error || !data) throw new Error("Diary query failed");
    rows.push(...(data as unknown as T[]));
    if (data.length < size) return rows;
  }
}

export const summaries = () => pages<DiarySummary>("id,date,time,title,place,weather,mode,revision");

const fetchCachedDirectory = unstable_cache(
  async (): Promise<DiaryListing[]> => {
    const [published, locks, media] = await Promise.all([
      pages<Omit<PublicDiary, "hasMedia">>(
        "id,date,time,title,body,mode,place,weather,revision",
        "public",
      ),
      pages<{ date: string }>("date", "locked"),
      pages<{ id: string }>("id", "public", true),
    ]);
    const ids = new Set(media.map((row) => row.id));
    const articles = published.map((row) => ({ ...row, hasMedia: ids.has(row.id) }));
    return [
      ...articles,
      ...locks.map(({ date }) => ({ date, mode: "locked" as const })),
    ].sort((a, b) => b.date.localeCompare(a.date));
  },
  ["wincy-diary-directory-v1"],
  { tags: [CACHE_TAG_DIARY], revalidate: 3600 },
);

export function directory(): Promise<DiaryListing[]> {
  return fetchCachedDirectory();
}

const fetchCachedUnlockedDirectory = unstable_cache(
  async (): Promise<DiaryListing[]> => {
    const [visible, media] = await Promise.all([
      pages<Omit<DiaryEntry, "image" | "ink">>(
        "id,date,time,title,body,mode,place,weather,revision",
        "visible",
      ),
      pages<{ id: string }>("id", "visible", true),
    ]);
    const ids = new Set(media.map((row) => row.id));
    return visible
      .map((row) => ({
        ...row,
        mode: "public" as const,
        hasMedia: ids.has(row.id),
        ...(row.mode === "locked" ? { wasLocked: true } : {}),
      }))
      .sort((a, b) => b.date.localeCompare(a.date));
  },
  ["wincy-diary-unlocked-directory-v1"],
  { tags: [CACHE_TAG_DIARY], revalidate: 3600 },
);

export function unlockedDirectory(): Promise<DiaryListing[]> {
  return fetchCachedUnlockedDirectory();
}
