import { unstable_cache } from "next/cache";
import { getAdminSupabase } from "./admin-auth";
import { CACHE_TAG_DIARY } from "./cache-tags";
import type {
  DiaryEntry,
  DiaryListing,
  DiaryStatsMap,
  DiarySummary,
  PublicDiary,
} from "./diary-types";
import { sanitizeInkData } from "./reply-format";

export const diaryId = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
export const FEATURED_META_ID = "00000000-0000-4000-8000-000000000001";
export const STATS_META_ID = "00000000-0000-4000-8000-000000000002";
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
    let query = db
      .from("diary_entries")
      .select(fields)
      .neq("id", FEATURED_META_ID)
      .neq("id", STATS_META_ID);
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

const fetchCachedFeaturedId = unstable_cache(
  async (): Promise<string | null> => {
    const db = getAdminSupabase();
    if (!db) return null;
    const { data, error } = await db
      .from("diary_entries")
      .select("body")
      .eq("id", FEATURED_META_ID)
      .maybeSingle();
    if (error || !data?.body) return null;
    const candidate = data.body.trim();
    return diaryId.test(candidate) ? candidate : null;
  },
  ["wincy-diary-featured-id-v1"],
  { tags: [CACHE_TAG_DIARY], revalidate: 3600 },
);

export function getFeaturedDiaryId(): Promise<string | null> {
  return fetchCachedFeaturedId();
}

export async function setFeaturedDiaryId(targetId: string | null): Promise<void> {
  const db = getAdminSupabase();
  if (!db) throw new Error("Diary database unavailable");
  if (!targetId) {
    const { error } = await db.from("diary_entries").delete().eq("id", FEATURED_META_ID);
    if (error) throw new Error("Failed to clear featured diary");
    return;
  }
  const { error } = await db.from("diary_entries").upsert({
    id: FEATURED_META_ID,
    date: "1000-01-01",
    time: "00:00",
    mode: "private",
    title: "__featured_diary__",
    body: targetId,
    place: "",
    weather: "",
    image: null,
    ink: null,
    revision: 1,
  });
  if (error) throw new Error("Failed to save featured diary");
}

export async function getFeaturedDiary(): Promise<PublicDiary | null> {
  const [entries, featuredId] = await Promise.all([
    directory().catch(() => [] as DiaryListing[]),
    getFeaturedDiaryId().catch(() => null),
  ]);
  const publics = entries.filter((e): e is PublicDiary => e.mode === "public");
  if (publics.length === 0) return null;
  if (featuredId) {
    const hit = publics.find((e) => e.id === featuredId);
    if (hit) return hit;
  }
  return publics[0];
}

function parseStatsMap(raw?: string | null): DiaryStatsMap {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const out: DiaryStatsMap = {};
    for (const [key, val] of Object.entries(parsed as Record<string, unknown>)) {
      if (!diaryId.test(key) || !val || typeof val !== "object") continue;
      const v = Number((val as { views?: unknown }).views) || 0;
      const c = Number((val as { completes?: unknown }).completes) || 0;
      out[key] = {
        views: Math.max(0, Math.floor(v)),
        completes: Math.max(0, Math.floor(c)),
      };
    }
    return out;
  } catch {
    return {};
  }
}

export async function getDiaryStats(): Promise<DiaryStatsMap> {
  const db = getAdminSupabase();
  if (!db) return {};
  const { data, error } = await db
    .from("diary_entries")
    .select("body")
    .eq("id", STATS_META_ID)
    .maybeSingle();
  if (error || !data?.body) return {};
  return parseStatsMap(data.body);
}

export async function recordDiaryStat(
  targetId: string,
  type: "view" | "complete",
): Promise<void> {
  const db = getAdminSupabase();
  if (!db) return;

  for (let attempt = 0; attempt < 4; attempt++) {
    const { data, error } = await db
      .from("diary_entries")
      .select("body,revision")
      .eq("id", STATS_META_ID)
      .maybeSingle();
    if (error) return;

    const map = parseStatsMap(data?.body);
    const cur = map[targetId] ?? { views: 0, completes: 0 };
    if (type === "view") {
      cur.views += 1;
    } else {
      cur.completes += 1;
      if (cur.views < cur.completes) cur.views = cur.completes;
    }
    map[targetId] = cur;
    const serialized = JSON.stringify(map);
    if (serialized.length > 49500) return;

    if (!data) {
      const { error: insErr } = await db.from("diary_entries").insert({
        id: STATS_META_ID,
        date: "1000-01-01",
        time: "00:00",
        mode: "private",
        title: "__diary_stats__",
        body: serialized,
        place: "",
        weather: "",
        image: null,
        ink: null,
        revision: 1,
      });
      if (!insErr) return;
      continue;
    }

    const { data: updated, error: updErr } = await db
      .from("diary_entries")
      .update({ body: serialized, revision: data.revision + 1 })
      .eq("id", STATS_META_ID)
      .eq("revision", data.revision)
      .select("id")
      .maybeSingle();
    if (!updErr && updated) return;
  }
}
