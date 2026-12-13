import type { ReplyInkData } from "./reply-format";

export interface DiaryEntry {
  id: string;
  date: string;
  time: string;
  title: string;
  body: string;
  place: string;
  weather: string;
  image: string | null;
  ink: ReplyInkData | null;
  mode: "public" | "locked" | "private" | "draft";
  revision: number;
}

export type DiarySummary = Pick<DiaryEntry, "id" | "date" | "title" | "mode" | "time" | "revision">;

export type DiaryListing =
  | { date: string; mode: "locked" }
  | (Pick<DiaryEntry, "date" | "id" | "title" | "body" | "time"> & { mode: "public" });
