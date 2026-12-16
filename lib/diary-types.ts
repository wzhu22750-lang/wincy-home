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

export type DiarySummary = Pick<
  DiaryEntry,
  "id" | "date" | "title" | "place" | "weather" | "mode" | "time" | "revision"
>;

export type PublicDiary = Omit<DiaryEntry, "image" | "ink" | "mode"> & {
  mode: "public";
  hasMedia: boolean;
  wasLocked?: boolean;
};

export type DiaryListing = { date: string; mode: "locked" } | PublicDiary;

export interface DiaryStat {
  views: number;
  completes: number;
}

export type DiaryStatsMap = Record<string, DiaryStat>;
