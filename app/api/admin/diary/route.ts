import { randomUUID } from "node:crypto";
import { revalidatePath, revalidateTag } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { getAdminSupabase, isAdminAuthenticated } from "@/lib/admin-auth";
import { CACHE_TAG_DIARY } from "@/lib/cache-tags";
import {
  diaryId,
  entryFields,
  getDiaryStats,
  getFeaturedDiaryId,
  parseEntry,
  setFeaturedDiaryId,
  summaries,
} from "@/lib/diary-server";

export const dynamic = "force-dynamic";

function respond(data: object, status = 200) {
  return NextResponse.json(data, { status, headers: { "Cache-Control": "private, no-store" } });
}
const fail = (error: string, status = 400) => respond({ error }, status);
const unavailable = () => fail("日记存储暂不可用，请检查数据库连接和日记迁移。", 503);
const conflict = () => fail("日记已更改或删除，请保留当前内容并刷新后再试。", 409);

async function handle(req: NextRequest) {
  if (!(await isAdminAuthenticated())) return fail("登录已过期，请重新登录后台。", 401);
  const db = getAdminSupabase();
  if (!db) return unavailable();
  const params = req.nextUrl.searchParams;
  const id = params.get("id");
  const draftVersion = params.get("version");
  if (draftVersion !== null && !diaryId.test(draftVersion)) return fail("草稿版本无效");
  const draftConflict = () => fail("草稿已在其他页面改变，请先保留当前内容并刷新。", 409);
  try {
    if (req.method === "GET") {
      if (id !== null) {
        if (!diaryId.test(id)) return fail("日记编号无效");
        const { data, error } = await db
          .from("diary_entries")
          .select(entryFields)
          .eq("id", id)
          .maybeSingle();
        if (error) return unavailable();
        return data ? respond({ entry: data }) : fail("日记不存在", 404);
      }
      const [entries, draft, featuredId, stats] = await Promise.all([
        summaries(),
        db.from("diary_autosave").select("entry,version").eq("id", 1).maybeSingle(),
        getFeaturedDiaryId().catch(() => null),
        getDiaryStats().catch(() => ({})),
      ]);
      if (draft.error) return unavailable();
      return respond({
        entries,
        draft: draft.data?.entry ?? null,
        draftVersion: draft.data?.version ?? null,
        featuredId,
        stats,
      });
    }

    if (req.method === "DELETE") {
      if (params.get("draft") === "1") {
        if (!draftVersion) return draftConflict();
        const { data, error } = await db
          .from("diary_autosave")
          .delete()
          .eq("id", 1)
          .eq("version", draftVersion)
          .select("id")
          .maybeSingle();
        if (error) return unavailable();
        return data ? respond({ ok: true }) : draftConflict();
      }
      const version = Number(params.get("revision"));
      if (!id || !diaryId.test(id) || !Number.isSafeInteger(version) || version < 1)
        return fail("删除参数无效");
      const { data, error } = await db
        .from("diary_entries")
        .delete()
        .eq("id", id)
        .eq("revision", version)
        .select("id")
        .maybeSingle();
      if (error) return unavailable();
      if (!data) return conflict();
      revalidateTag(CACHE_TAG_DIARY);
      revalidatePath("/diary");
      revalidatePath(`/diary/${id}`);
      return respond({ ok: true });
    }

    if (req.method === "PATCH") {
      if (req.headers.get("content-type")?.split(";")[0] !== "application/json")
        return fail("请使用 JSON", 415);
      const body = (await req.json()) as {
        id?: unknown;
        revision?: unknown;
        mode?: unknown;
        featuredId?: unknown;
      };
      if ("featuredId" in body) {
        const nextFeatured =
          body.featuredId === null || body.featuredId === ""
            ? null
            : typeof body.featuredId === "string" && diaryId.test(body.featuredId)
              ? body.featuredId
              : undefined;
        if (nextFeatured === undefined) return fail("精选日记编号无效");
        if (nextFeatured) {
          const { data: check } = await db
            .from("diary_entries")
            .select("id,mode")
            .eq("id", nextFeatured)
            .maybeSingle();
          if (!check || check.mode !== "public") {
            return fail("只有公开日记可以设为首页精选。");
          }
        }
        await setFeaturedDiaryId(nextFeatured);
        revalidateTag(CACHE_TAG_DIARY);
        revalidatePath("/");
        return respond({ featuredId: nextFeatured });
      }
      const targetId = typeof body.id === "string" ? body.id : "";
      const targetRev = typeof body.revision === "number" ? body.revision : -1;
      const targetMode = typeof body.mode === "string" ? body.mode : "";
      if (
        !diaryId.test(targetId) ||
        !Number.isSafeInteger(targetRev) ||
        targetRev < 1 ||
        !["public", "locked", "private", "draft"].includes(targetMode)
      ) {
        return fail("切换可见性参数无效");
      }
      const { data, error } = await db
        .from("diary_entries")
        .update({ mode: targetMode, revision: targetRev + 1 })
        .eq("id", targetId)
        .eq("revision", targetRev)
        .select("id,mode,revision")
        .maybeSingle();
      if (error) return unavailable();
      if (!data) return conflict();
      revalidateTag(CACHE_TAG_DIARY);
      revalidatePath("/");
      revalidatePath("/diary");
      revalidatePath(`/diary/${targetId}`);
      return respond({ entry: data });
    }

    if (req.headers.get("content-type")?.split(";")[0] !== "application/json")
      return fail("请使用 JSON", 415);
    if (Number(req.headers.get("content-length")) > 4000000)
      return fail("内容过大，请缩小图片或减少笔迹。", 413);
    const raw = await req.text();
    if (Buffer.byteLength(raw) > 4000000) return fail("内容过大，请缩小图片或减少笔迹。", 413);
    const entry = parseEntry(JSON.parse(raw));
    if (!entry) return fail("请检查日期、字数、图片和手写内容。");
    if (req.method === "PUT") {
      const drafts = db.from("diary_autosave");
      const write = draftVersion
        ? drafts.update({ entry, version: randomUUID() }).eq("id", 1).eq("version", draftVersion)
        : drafts.insert({ id: 1, entry });
      const { data, error } = await write.select("version").maybeSingle();
      if (error && error.code !== "23505") return unavailable();
      return data ? respond({ version: data.version }) : draftConflict();
    }
    const { id: entryId, revision, ...fields } = entry;
    if (!fields.body.trim() && !fields.title.trim() && !fields.image && !fields.ink)
      return fail("先写一点内容吧。");
    const table = db.from("diary_entries");
    const write = entryId
      ? table
          .update({ ...fields, revision: revision + 1 })
          .eq("id", entryId)
          .eq("revision", revision)
      : table.insert(fields);
    const { data, error } = await write.select(entryFields).maybeSingle();
    if (error) return unavailable();
    if (!data) return conflict();
    revalidateTag(CACHE_TAG_DIARY);
    revalidatePath("/diary");
    revalidatePath(`/diary/${data.id}`);
    return respond({ entry: data });
  } catch (err) {
    return err instanceof SyntaxError ? fail("请求格式无效") : unavailable();
  }
}

export { handle as GET, handle as POST, handle as DELETE, handle as PUT, handle as PATCH };
